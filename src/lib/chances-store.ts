import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  buildChances, GUIDE, gaps, isActive, programName, score, snapshot, STEP_KINDS, SESSION_TRIGGERS, TAKING_STUDENTS, worksheetInput, worksheetProblems,
  type Chances, type Estimate, type ProgramChances, type Session, type Snapshot, type Step, type Suggestion,
} from "@/lib/chances";
import type { Folio } from "@/lib/schema";
import { check, createItem, loadFolio, UserError } from "@/lib/store";

/** Reads and writes for the chances page. Like store.ts, it acts with the user's own token. */

export async function loadChances(db: SupabaseClient): Promise<{ folio: Folio; chances: Chances }> {
  const [folio, estimates, sessions, steps, suggestions] = await Promise.all([
    loadFolio(db),
    db.from("chance_estimates").select("*").order("created_at", { ascending: false }).limit(500),
    db.from("chance_sessions").select("*").order("created_at", { ascending: false }).limit(50),
    db.from("chance_steps").select("*").order("id", { ascending: false }).limit(1000),
    db.from("pi_suggestions").select("*").order("created_at"),
  ]);
  for (const result of [estimates, sessions, steps, suggestions]) check(result.error);
  return {
    folio,
    chances: buildChances(folio, {
      estimates: (estimates.data ?? []) as Estimate[],
      sessions: (sessions.data ?? []) as Session[],
      steps: ((steps.data ?? []) as Step[]).reverse(),
      suggestions: (suggestions.data ?? []) as Suggestion[],
    }),
  };
}

/** Changes whenever a fact that matters does, so nobody can save an estimate made from old facts. */
const versionOf = (facts: Snapshot) => createHash("sha256").update(JSON.stringify(Object.entries(facts).sort(([a], [b]) => a.localeCompare(b)))).digest("hex").slice(0, 12);

const without = <T extends object>(row: T, ...keys: string[]) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
const tidy = <T extends object>(row: T) => without(row, "user_id", "created_at", "updated_at", "position", "logo_path");

function describeLatest({ latest, changes }: ProgramChances) {
  if (!latest) return null;
  return {
    likely_percent: latest.likely, range_percent: [latest.low, latest.high], confidence: latest.confidence,
    estimated_at: latest.created_at, changed_since: changes, worksheet: latest.worksheet,
  };
}

/** Everything an agent needs to estimate. Always built fresh. */
function contextFor(folio: Folio, chances: Chances, session: Pick<Session, "id" | "trigger" | "program_ids">) {
  const { profile } = folio;
  const wanted = chances.programs.filter((entry) => session.program_ids.includes(entry.program.id));
  return {
    session_id: session.id,
    trigger: session.trigger,
    auto_update: chances.autoUpdate,
    applicant: {
      profile: without(tidy(profile), "accent", "avatar_path", "avatar_frame", "banner_path", "banner_frame", "github_repos", "chances_auto_update"),
      education: folio.education.map(tidy),
      publications: folio.publications.map(tidy),
      activities: folio.activities.map(tidy),
      updates: folio.updates.map(tidy),
      recommenders: folio.recommenders.map((person) => without(tidy(person), "photo_path", "photo_url")),
    },
    programs: wanted.map((entry) => ({
      ...tidy(entry.program),
      context_version: versionOf(snapshot(folio, entry.program)),
      labs: entry.labs.map((lab) => ({ ...tidy(lab), tasks: lab.tasks.map(tidy) })),
      gaps: gaps(folio, entry),
      previous_estimate: describeLatest(entry),
      saved_in_this_session: entry.latest?.session_id === session.id,
      pi_suggestions: entry.suggestions.map((suggestion) => without(tidy(suggestion), "program_id", "session_id")),
    })),
  };
}

/** The overview an agent gets without starting a session. */
export async function readChances(db: SupabaseClient) {
  const { chances } = await loadChances(db);
  return {
    auto_update: chances.autoUpdate,
    programs: chances.programs.map((entry) => ({
      ...tidy(entry.program), outcome: entry.outcome,
      labs: entry.labs.map(({ id, lab_name, pi_name }) => ({ id, lab_name, pi_name })),
      estimate: describeLatest(entry),
      history: entry.history,
      pi_suggestions: entry.suggestions.map((suggestion) => without(tidy(suggestion), "program_id", "session_id")),
    })),
    out_of_date: chances.outdated.map(outdatedEntry),
    labs_without_a_program: chances.labsWithoutProgram.map(({ id, lab_name }) => ({ id, lab_name })),
    recent_sessions: chances.sessions.slice(0, 5).map((session) => ({ ...tidy(session), started_at: session.created_at, steps: session.steps.map(({ kind, body }) => ({ kind, body })) })),
  };
}

const outdatedEntry = ({ program, latest, changes }: ProgramChances) => ({ program_id: program.id, program: programName(program), why: latest ? changes : ["Not calculated yet"] });

/** Sent along with every edit an agent makes, so it learns right away that the chances are behind. */
export async function chancesNotice(db: SupabaseClient) {
  const { data, error } = await db.from("chance_estimates").select("id").limit(1);
  check(error);
  if (!data?.length) return undefined;
  const { chances } = await loadChances(db);
  if (!chances.outdated.length) return undefined;
  const working = chances.sessions.some((session) => isActive(session, Date.now()));
  return {
    out_of_date: chances.outdated.map(outdatedEntry),
    auto_update: chances.autoUpdate,
    what_to_do: working
      ? "A chances session is open. If it's yours, call get_chances_context again before saving the next estimate."
      : chances.autoUpdate
        ? "The user wants their chances kept up to date. Finish all of your current edits first, then call start_chances_session once with trigger 'profile_changed', without asking, and tell the user what moved."
        : "The user turned automatic updates off. Don't recalculate unless they ask. You may mention that the chances are out of date.",
  };
}

export const startInput = z.strictObject({
  trigger: z.enum(SESSION_TRIGGERS).describe("requested: the user asked. profile_changed: an automatic update after something changed. plan_changed: the user changed their PIs or programs and wants a new calculation"),
  agent: z.string().trim().min(1).max(60).describe("Your own name, such as 'Claude' or 'ChatGPT', for the log"),
  reason: z.string().trim().min(5).max(500).describe("One sentence on why you're calculating now, for the log"),
  program_ids: z.array(z.uuid()).min(1).max(100).optional().describe("Leave out for every program that needs it"),
});

export async function startSession(db: SupabaseClient, input: z.infer<typeof startInput>) {
  const { folio, chances } = await loadChances(db);
  if (input.trigger === "profile_changed" && !chances.autoUpdate) throw new UserError("The user turned automatic updates off. Only recalculate when they ask, with trigger 'requested'.");
  if (!chances.programs.length) throw new UserError("There are no programs yet. Set both university and program on each lab with update_lab, or add one with add_program.");
  const unknown = input.program_ids?.filter((id) => !chances.programs.some((entry) => entry.program.id === id)) ?? [];
  if (unknown.length) throw new UserError(`There is no program with the id ${unknown.join(", ")}. Call get_chances for the current ids.`);

  const undecided = chances.programs.filter((entry) => !entry.outcome);
  const chosen = input.program_ids ? chances.programs.filter((entry) => input.program_ids!.includes(entry.program.id)) : input.trigger === "profile_changed" ? chances.outdated : undecided;
  if (!chosen.length) throw new UserError(input.trigger === "profile_changed" ? "Every estimate is already up to date." : "Every program has already given an answer, so there is nothing to estimate.");

  // An older session that never finished gives way to this one.
  const { error: stopError } = await db.from("chance_sessions").update({ status: "stopped", finished_at: new Date().toISOString() }).eq("status", "running");
  check(stopError);
  const { data, error } = await db.from("chance_sessions")
    .insert({ trigger: input.trigger, agent: input.agent, reason: input.reason, program_ids: chosen.map((entry) => entry.program.id) }).select().single();
  if (error?.code === "23505") throw new UserError("Another session started at the same moment. Wait for it to finish, then try again.");
  check(error);
  return { guide: GUIDE, ...contextFor(folio, chances, data as Session), labs_without_a_program: chances.labsWithoutProgram.map(({ id, lab_name }) => ({ id, lab_name })) };
}

async function openSession(db: SupabaseClient, id: string): Promise<Session> {
  const { data, error } = await db.from("chance_sessions").select("*").eq("id", id).maybeSingle();
  check(error);
  if (!data) throw new UserError("There is no session with that id. Call start_chances_session.");
  if (data.status === "stopped") throw new UserError("This session was stopped because a newer one started. Call start_chances_session to begin again.");
  if (data.status === "finished") throw new UserError("This session is finished. Call start_chances_session to begin a new one.");
  return data as Session;
}

export async function readContext(db: SupabaseClient, sessionId: string) {
  const session = await openSession(db, sessionId);
  const { folio, chances } = await loadChances(db);
  return contextFor(folio, chances, session);
}

const MOST_STEPS = 150;

export async function logStep(db: SupabaseClient, sessionId: string, kind: (typeof STEP_KINDS)[number] | "result", body: string) {
  await openSession(db, sessionId);
  if (kind !== "result") {
    const { count, error } = await db.from("chance_steps").select("id", { count: "exact", head: true }).eq("session_id", sessionId);
    check(error);
    if ((count ?? 0) >= MOST_STEPS) throw new UserError("This session's log is full. Finish the session.");
  }
  const { error } = await db.from("chance_steps").insert({ session_id: sessionId, kind, body: body.slice(0, 1000) });
  check(error);
  return { logged: true };
}

const samePerson = (a: string, b: string) => {
  const plain = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/^((dr|prof|professor)\.?\s+)+/, "").replace(/[^\p{L}]+/gu, " ").trim();
  return plain(a) !== "" && plain(a) === plain(b);
};

export const suggestInput = z.strictObject({
  session_id: z.uuid(),
  program_id: z.uuid(),
  pi_name: z.string().trim().min(1).max(200),
  lab_name: z.string().trim().min(1).max(300),
  url: z.url({ protocol: /^https?$/ }).max(2000).describe("The lab's or PI's own page, which you have opened"),
  summary: z.string().trim().min(10).max(2000).describe("One or two sentences on what the lab does"),
  reason: z.string().trim().min(20).max(2000).describe("Why this PI may suit the user better, naming a recent paper and something the user has done, and how they compare with the PIs already listed"),
  taking_students: z.enum(TAKING_STUDENTS),
});

export async function suggestPi(db: SupabaseClient, { session_id, program_id, ...pi }: z.infer<typeof suggestInput>) {
  const session = await openSession(db, session_id);
  if (!session.program_ids.includes(program_id)) throw new UserError("That program isn't part of this session.");
  const { chances } = await loadChances(db);
  const entry = chances.programs.find(({ program }) => program.id === program_id);
  if (!entry) throw new UserError("That program no longer exists.");
  if (entry.labs.some((lab) => samePerson(lab.pi_name, pi.pi_name))) throw new UserError(`${pi.pi_name} is already on the user's list for this program.`);
  const earlier = entry.suggestions.find((suggestion) => samePerson(suggestion.pi_name, pi.pi_name));
  if (earlier?.status === "dismissed") throw new UserError(`The user already turned down ${pi.pi_name}${earlier.answer ? `: ${earlier.answer}` : ""}. Don't suggest them again.`);
  if (earlier?.status === "open") throw new UserError(`${pi.pi_name} is already suggested, with id ${earlier.id}, and waits for the user's answer.`);
  if (earlier) throw new UserError(`The user added ${pi.pi_name} before and later removed them. Ask before bringing them up again.`);
  if (entry.suggestions.filter((suggestion) => suggestion.session_id === session_id).length >= 3) throw new UserError("Three suggestions per program is the most in one session. Keep the strongest.");
  const { data, error } = await db.from("pi_suggestions").insert({ session_id, program_id, ...pi }).select().single();
  check(error);
  return tidy(data as Suggestion);
}

/** The user's answer to a suggestion. Saying yes adds the lab under the same program. */
export async function answerSuggestion(db: SupabaseClient, id: string, decision: "added" | "dismissed", answer = "") {
  if (!z.uuid().safeParse(id).success || !["added", "dismissed"].includes(decision)) throw new UserError("That answer isn't valid.");
  // Only an open suggestion can be answered, so a double click can't add a lab twice.
  const { data, error } = await db.from("pi_suggestions").update({ status: decision, answer: answer.trim().slice(0, 1000) })
    .eq("id", id).eq("status", "open").select("*, program:programs(name, university)").maybeSingle();
  check(error);
  if (!data) throw new UserError("That suggestion was already answered, or no longer exists.");
  if (decision === "dismissed") return { status: decision };
  try {
    const lab = await createItem(db, "lab", {
      lab_name: data.lab_name, pi_name: data.pi_name, url: data.url, summary: data.summary, why_fit: data.reason,
      university: data.program.university, program: data.program.name,
    });
    return { status: decision, lab_id: lab.id };
  } catch (failure) {
    await db.from("pi_suggestions").update({ status: "open" }).eq("id", id);
    throw failure;
  }
}

export const estimateInput = worksheetInput.extend({
  session_id: z.uuid(),
  program_id: z.uuid(),
  context_version: z.string().max(40).describe("The program's context_version from the last start_chances_session or get_chances_context"),
});

export async function saveEstimate(db: SupabaseClient, input: z.infer<typeof estimateInput>) {
  const { session_id, program_id, context_version, ...draft } = input;
  const worksheet = worksheetInput.parse(draft);
  const session = await openSession(db, session_id);
  if (!session.program_ids.includes(program_id)) throw new UserError("That program isn't part of this session.");
  const { folio, chances } = await loadChances(db);
  const entry = chances.programs.find(({ program }) => program.id === program_id);
  if (!entry) throw new UserError("That program no longer exists.");

  const facts = snapshot(folio, entry.program);
  if (versionOf(facts) !== context_version) throw new UserError("Nothing was saved: the profile or this program's labs changed after you read them. Call get_chances_context, check whether your ratings still hold, and save with the new context_version.");
  const problems = worksheetProblems(worksheet, folio, entry.program);
  if (problems.length) throw new UserError(`Nothing was saved. Fix these and send it again:\n- ${problems.join("\n- ")}`);

  const result = score(worksheet);
  const { error } = await db.from("chance_estimates").upsert(
    { session_id, program_id, ...result, worksheet, snapshot: facts, created_at: new Date().toISOString() },
    { onConflict: "session_id,program_id" },
  );
  check(error);
  // Compare with the last session's estimate, not an earlier try in this one.
  const estimates = await db.from("chance_estimates").select("likely").eq("program_id", program_id).neq("session_id", session_id).order("created_at", { ascending: false }).limit(1);
  check(estimates.error);
  const before = (estimates.data?.[0]?.likely as number | undefined) ?? null;
  await logStep(db, session_id, "result", `${programName(entry.program)}: about ${result.likely}%, between ${result.low}% and ${result.high}%${before === null ? "" : before === result.likely ? ", the same as before" : `, was ${before}%`}`);
  const open = entry.suggestions.filter((suggestion) => suggestion.status === "open");
  return {
    program: programName(entry.program), likely_percent: result.likely, range_percent: [result.low, result.high], confidence: result.confidence, previous_percent: before,
    ...(open.length ? { suggestions_waiting: open.map(({ id, pi_name }) => ({ id, pi_name })), note: "If the user is here, settle these with them. If their list of PIs changes, call get_chances_context and save this estimate again." } : {}),
  };
}

export const finishInput = z.strictObject({
  session_id: z.uuid(),
  summary: z.string().trim().min(20).max(2000).describe("For the log, in plain words to the user: what you looked at, what moved and why, and what's still open"),
  skipped: z.array(z.strictObject({ program_id: z.uuid(), reason: z.string().trim().min(5).max(500) })).max(100).optional().describe("Programs of this session you couldn't estimate"),
});

export async function finishSession(db: SupabaseClient, { session_id, summary, skipped = [] }: z.infer<typeof finishInput>) {
  const session = await openSession(db, session_id);
  const { chances } = await loadChances(db);
  const inScope = chances.programs.filter((entry) => session.program_ids.includes(entry.program.id));
  const isSkipped = (entry: ProgramChances) => skipped.some((item) => item.program_id === entry.program.id);
  const missing = inScope.filter((entry) => entry.latest?.session_id !== session_id && !isSkipped(entry));
  if (missing.length) throw new UserError(`Not finished yet. Save an estimate for these, or list them in skipped with the reason: ${missing.map((entry) => `${programName(entry.program)} (${entry.program.id})`).join("; ")}`);

  for (const entry of inScope.filter(isSkipped)) {
    await logStep(db, session_id, "note", `Skipped ${programName(entry.program)}: ${skipped.find((item) => item.program_id === entry.program.id)!.reason}`);
  }
  const { error } = await db.from("chance_sessions").update({ status: "finished", summary, finished_at: new Date().toISOString() }).eq("id", session_id).eq("status", "running");
  check(error);
  return {
    finished: true,
    estimates: inScope.filter((entry) => entry.latest?.session_id === session_id).map(({ program, latest }) => ({ program: programName(program), likely_percent: latest!.likely, range_percent: [latest!.low, latest!.high], confidence: latest!.confidence })),
    suggestions_waiting: inScope.flatMap((entry) => entry.suggestions.filter((suggestion) => suggestion.status === "open").map(({ id, pi_name }) => ({ id, pi_name, program: programName(entry.program) }))),
    changed_since_saving: inScope.filter((entry) => entry.latest?.session_id === session_id && entry.changes.length).map(outdatedEntry),
  };
}
