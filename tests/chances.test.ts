import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { FACTOR_IDS, type Worksheet } from "@/lib/chances";
import { answerSuggestion, chancesNotice, finishSession, loadChances, logStep, readContext, saveEstimate, startSession, suggestPi } from "@/lib/chances-store";
import { createItem, deleteItem, loadFolio, saveProfile, updateItem } from "@/lib/store";

/** Runs against the local Supabase stack: `npx supabase start` first. */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("Refusing to run against a hosted project");

async function signUp() {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await db.auth.signUp({ email: `${crypto.randomUUID()}@example.com`, password: crypto.randomUUID() });
  if (error) throw error;
  return db;
}

const sheet = (labIds: string[]): Worksheet => ({
  base_rate: { percent: 8, kind: "official_program", year: 2026, url: "https://example.com/stats", note: "Published by the department." },
  factors: Object.fromEntries(FACTOR_IDS.map((id) => [id, { known: false, rating: 0, evidence: "Nothing found about this yet." }])) as Worksheet["factors"],
  advisors: labIds.map((lab_id) => ({ lab_id, fit: "good", knows_user: false, taking_students: "unknown", note: "Works on related problems." })),
  other_pis: "Checked everyone else in the department.",
  summary: "You compare well with the usual applicants.",
  next_steps: [{ action: "Write to the PI about their paper.", factor: "advisor_connection" }],
  sources: [{ title: "Statistics", url: "https://example.com/stats" }],
});
const start = (db: SupabaseClient, trigger: "requested" | "profile_changed" = "requested") => startSession(db, { trigger, agent: "Test", reason: "Testing it" });
const mit = { university: "MIT", program: "PhD in Mechanical Engineering" };

describe("programs", () => {
  let db: SupabaseClient;
  beforeEach(async () => { db = await signUp(); });

  it("puts labs with the same program together, whatever the case", async () => {
    await createItem(db, "lab", { lab_name: "A", ...mit });
    await createItem(db, "lab", { lab_name: "B", university: "mit ", program: "PhD in mechanical engineering" });
    await createItem(db, "lab", { lab_name: "C", program: "No university" });
    const { programs, labs } = await loadFolio(db);
    expect(programs).toHaveLength(1);
    expect(labs.map((lab) => lab.program_id)).toEqual([programs[0].id, programs[0].id, null]);
  });

  it("follows renames both ways and leaves no empty program behind", async () => {
    const lab = await createItem(db, "lab", { lab_name: "A", university: "MIT", program: "PhD Mecanical" });
    await updateItem(db, "lab", lab.id, { program: mit.program });
    let folio = await loadFolio(db);
    expect(folio.programs.map((program) => program.name)).toEqual([mit.program]);
    await updateItem(db, "program", folio.programs[0].id, { name: "PhD in Robotics" });
    folio = await loadFolio(db);
    expect(folio.labs[0]).toMatchObject({ program: "PhD in Robotics", program_id: folio.programs[0].id });
    await expect(deleteItem(db, "program", folio.programs[0].id)).rejects.toThrow("under this program: A");
    await expect(createItem(db, "program", { name: "phd in robotics", university: "MIT" })).rejects.toThrow("already on your list");
    await deleteItem(db, "lab", lab.id);
    expect((await loadFolio(db)).programs).toEqual([]);
    const funded = await createItem(db, "lab", { lab_name: "B", ...mit });
    await updateItem(db, "program", String(funded.program_id), { funding: "advisor_funded" });
    await deleteItem(db, "lab", funded.id);
    expect((await loadFolio(db)).programs).toHaveLength(1);
  });
});

describe("a calculation session", () => {
  let db: SupabaseClient;
  let labId: string;
  beforeEach(async () => {
    db = await signUp();
    labId = (await createItem(db, "lab", { lab_name: "A", pi_name: "Dr. Ada Byron", ...mit })).id;
    await updateItem(db, "program", (await loadFolio(db)).programs[0].id, { funding: "funded", funding_details: "Five years." });
  });

  it("goes from start to finish and keeps a log", async () => {
    expect(await chancesNotice(db)).toBeUndefined();
    const session = await start(db);
    const [program] = session.programs;
    const save = { session_id: session.session_id, program_id: String((program as unknown as { id: string }).id), context_version: program.context_version };
    await expect(finishSession(db, { session_id: session.session_id, summary: "Finished too early, on purpose." })).rejects.toThrow("Not finished yet");
    await expect(saveEstimate(db, { ...sheet([]), ...save })).rejects.toThrow("advisors: A");
    await logStep(db, session.session_id, "research", "Read the admissions page.");
    expect(await saveEstimate(db, { ...sheet([labId]), ...save })).toMatchObject({ likely_percent: 8, previous_percent: null });
    await finishSession(db, { session_id: session.session_id, summary: "One program, one estimate." });
    await expect(logStep(db, session.session_id, "note", "Too late now")).rejects.toThrow("finished");
    const { chances } = await loadChances(db);
    expect(chances.sessions[0].steps.map((step) => step.kind)).toEqual(["research", "result"]);
    expect(chances.programs[0].latest?.likely).toBe(8);
    expect(chances.outdated).toEqual([]);
  });

  it("refuses an estimate made from old facts", async () => {
    const session = await start(db);
    const id = (session.programs[0] as unknown as { id: string }).id;
    const save = { ...sheet([labId]), session_id: session.session_id, program_id: id, context_version: session.programs[0].context_version };
    await createItem(db, "publication", { title: "Brand new paper" });
    await expect(saveEstimate(db, save)).rejects.toThrow("changed after you read them");
    const fresh = await readContext(db, session.session_id);
    await saveEstimate(db, { ...save, context_version: fresh.programs[0].context_version });
  });

  it("won't estimate until funding has been looked up", async () => {
    const program_id = (await loadFolio(db)).programs[0].id;
    await expect(updateItem(db, "program", program_id, { funding: "free money" })).rejects.toThrow("funding");
    await updateItem(db, "program", program_id, { funding: "unknown", funding_details: "" });
    const session = await start(db);
    const save = { ...sheet([labId]), session_id: session.session_id, program_id, context_version: session.programs[0].context_version };
    await expect(saveEstimate(db, save)).rejects.toThrow("funding: not checked yet");
    await updateItem(db, "program", program_id, { funding: "fellowship_expected", funding_url: "https://example.com/funding" });
    await expect(saveEstimate(db, save)).rejects.toThrow("changed after you read them");
    const fresh = await readContext(db, session.session_id);
    expect(fresh.programs[0].gaps.join(" ")).toContain("expects an outside fellowship");
    await saveEstimate(db, { ...save, context_version: fresh.programs[0].context_version });
  });

  it("tells agents about changes, and respects the setting", async () => {
    const session = await start(db);
    const id = (session.programs[0] as unknown as { id: string }).id;
    await saveEstimate(db, { ...sheet([labId]), session_id: session.session_id, program_id: id, context_version: session.programs[0].context_version });
    await finishSession(db, { session_id: session.session_id, summary: "One program, one estimate." });
    await expect(start(db, "profile_changed")).rejects.toThrow("already up to date");
    await createItem(db, "publication", { title: "New paper" });
    expect(await chancesNotice(db)).toMatchObject({ auto_update: true, out_of_date: [{ why: ["Added: Paper “New paper”"] }], what_to_do: expect.stringContaining("start_chances_session") });
    await saveProfile(db, { chances_auto_update: false });
    expect(await chancesNotice(db)).toMatchObject({ auto_update: false, what_to_do: expect.stringContaining("Don't recalculate") });
    await expect(start(db, "profile_changed")).rejects.toThrow("turned automatic updates off");
    expect((await start(db)).programs).toHaveLength(1);
  });

  it("lets a newer session take over", async () => {
    const old = await start(db);
    await start(db);
    await expect(logStep(db, old.session_id, "note", "Still here")).rejects.toThrow("newer one started");
  });

  it("adds a suggested PI once, and never repeats one the user turned down", async () => {
    const session = await start(db);
    const program_id = (session.programs[0] as unknown as { id: string }).id;
    const suggest = (pi_name: string) => suggestPi(db, { session_id: session.session_id, program_id, pi_name, lab_name: `${pi_name}'s lab`, url: "https://example.com", summary: "Builds small machines.", reason: "Their latest paper matches your actuator work.", taking_students: "yes" });
    await expect(suggest("Prof. Ada Byron")).rejects.toThrow("already on the user's list");
    const [yes, no] = [await suggest("Grace Hopper"), await suggest("Alan Turing")] as { id: string }[];
    const answers = await Promise.allSettled([answerSuggestion(db, yes.id, "added"), answerSuggestion(db, yes.id, "added")]);
    expect(answers.map((answer) => answer.status).sort()).toEqual(["fulfilled", "rejected"]);
    await answerSuggestion(db, no.id, "dismissed", "Too theoretical");
    await expect(suggest("Alan Turing")).rejects.toThrow("Too theoretical");
    const { programs, labs } = await loadFolio(db);
    expect(programs).toHaveLength(1);
    expect(labs.map((lab) => lab.pi_name).sort()).toEqual(["Dr. Ada Byron", "Grace Hopper"]);
  });

  it("stays out of other people's reach", async () => {
    const eve = await signUp();
    const session = await start(db);
    const program_id = (session.programs[0] as unknown as { id: string }).id;
    await expect(logStep(eve, session.session_id, "note", "Hello there")).rejects.toThrow("no session");
    await expect(startSession(eve, { trigger: "requested", agent: "Eve", reason: "Testing it", program_ids: [program_id] })).rejects.toThrow();
    const planted = await eve.from("chance_steps").insert({ session_id: session.session_id, kind: "note", body: "x" });
    expect(planted.error).not.toBeNull();
    expect((await eve.from("labs").insert({ lab_name: "x", program_id })).data).toBeNull();
    expect((await loadChances(eve)).chances).toMatchObject({ programs: [], sessions: [] });
  });
});
