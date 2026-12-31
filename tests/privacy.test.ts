import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { createItem, deleteItem, loadFolio, reorderItems, saveProfile, updateItem } from "@/lib/store";

/** Runs against the local Supabase stack: `npx supabase start` first. */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
// These tests create and delete accounts, so they must never touch a hosted project.
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("Refusing to run against a hosted project");

async function signUp(name: string) {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signUp({
    email: `${crypto.randomUUID()}@example.com`, password: crypto.randomUUID(), options: { data: { full_name: name } },
  });
  if (error) throw error;
  return { db, id: data.user!.id };
}

const TABLES = ["profiles", "education", "publications", "activities", "updates", "programs", "labs", "lab_tasks", "recommenders",
  "chance_sessions", "chance_steps", "chance_estimates", "pi_suggestions"];
const pdf = new Blob(["%PDF-1.4"], { type: "application/pdf" });

describe("one user can't reach another's data", () => {
  let ada: { db: SupabaseClient; id: string };
  let eve: { db: SupabaseClient; id: string };
  let labId: string;

  beforeAll(async () => {
    [ada, eve] = await Promise.all([signUp("Ada"), signUp("Eve")]);
    labId = (await createItem(ada.db, "lab", { lab_name: "Ada's lab", university: "Yale University", program: "PhD" })).id;
    await Promise.all([
      createItem(ada.db, "lab_task", { lab_id: labId, title: "Task" }),
      createItem(ada.db, "education", { school: "Yale University" }),
      createItem(ada.db, "publication", { title: "Paper" }),
      createItem(ada.db, "activity", { title: "Activity" }),
      createItem(ada.db, "update", { body: "Update" }),
      createItem(ada.db, "recommender", { name: "Recommender" }),
    ]);
    const { data: lab } = await ada.db.from("labs").select("program_id").single();
    const program_id = lab!.program_id;
    const { data: session } = await ada.db.from("chance_sessions").insert({ trigger: "requested", program_ids: [program_id] }).select().single();
    const rows = await Promise.all([
      ada.db.from("chance_steps").insert({ session_id: session!.id, kind: "note", body: "Note" }),
      ada.db.from("chance_estimates").insert({ session_id: session!.id, program_id, low: 5, likely: 10, high: 20, confidence: "low", worksheet: {}, snapshot: {} }),
      ada.db.from("pi_suggestions").insert({ session_id: session!.id, program_id, pi_name: "PI", lab_name: "Lab", url: "https://example.com", reason: "Reason" }),
    ]);
    expect(rows.map((row) => row.error)).toEqual([null, null, null]);
  });

  it("starts each account with its own profile", async () => {
    expect((await loadFolio(ada.db)).profile.name).toBe("Ada");
    expect((await loadFolio(eve.db)).profile.name).toBe("Eve");
  });

  it.each(TABLES)("hides %s from other users and from visitors", async (table) => {
    const mine = await ada.db.from(table).select("user_id");
    expect(mine.data).toEqual([{ user_id: ada.id }]);
    const theirs = await eve.db.from(table).select("user_id").eq("user_id", ada.id);
    expect(theirs.data).toEqual([]);
    const visitor = await createClient(url, key).from(table).select("user_id");
    expect(visitor.error).not.toBeNull();
  });

  it("reorders your own list and never someone else's", async () => {
    const second = (await createItem(ada.db, "lab", { lab_name: "Second lab" })).id;
    await reorderItems(ada.db, "lab", [second, labId]);
    await expect(reorderItems(eve.db, "lab", [labId, second])).rejects.toThrow("aren't in this list");
    // Straight to the database, past the check in the app.
    expect((await eve.db.rpc("reorder_items", { item_table: "labs", ids: [labId, second] })).error).toBeNull();
    expect((await ada.db.rpc("reorder_items", { item_table: "profiles", ids: [] })).error).not.toBeNull();
    expect((await createClient(url, key).rpc("reorder_items", { item_table: "labs", ids: [] })).error).not.toBeNull();
    expect((await loadFolio(ada.db)).labs.map((lab) => lab.id)).toEqual([second, labId]);
    await deleteItem(ada.db, "lab", second);
  });

  it("refuses edits, deletions, planted rows and tasks on someone else's lab", async () => {
    await expect(updateItem(eve.db, "lab", labId, { lab_name: "Hacked" })).rejects.toThrow("no lab");
    await expect(deleteItem(eve.db, "lab", labId)).rejects.toThrow("no lab");
    await expect(createItem(eve.db, "lab_task", { lab_id: labId, title: "x" })).rejects.toThrow("no longer exists");
    expect((await eve.db.from("labs").insert({ lab_name: "x", user_id: ada.id })).error).not.toBeNull();
    expect((await loadFolio(ada.db)).labs[0].lab_name).toBe("Ada's lab");
  });

  it("trades a linked email for the main one only with the right password, and stops guessing", async () => {
    const visitor = createClient(url, key, { auth: { persistSession: false } });
    const [main, linked, password] = [`${crypto.randomUUID()}@example.com`, `${crypto.randomUUID()}@school.edu`, crypto.randomUUID()];
    const db = createClient(url, key, { auth: { persistSession: false } });
    expect((await db.auth.signUp({ email: main, password })).error).toBeNull();
    await saveProfile(db, { emails: [linked.toUpperCase()] });
    // Someone else listing the same address must not get in the way.
    await saveProfile(eve.db, { emails: [linked] });
    const ask = async (secret: string) => (await visitor.rpc("main_email_for_login", { linked_email: linked, password: secret })).data;
    expect(await ask(password)).toBe(main);
    expect(await Promise.all(Array.from({ length: 12 }, () => ask("wrong-password")))).toEqual(Array(12).fill(null));
    expect(await ask(password)).toBeNull();
    expect((await visitor.from("login_failures").select("*")).error).not.toBeNull();
    expect((await eve.db.from("login_failures").select("*")).error).not.toBeNull();
  }, 30_000);

  it("keeps files private", async () => {
    const path = `${ada.id}/${crypto.randomUUID()}-cv.pdf`;
    expect((await ada.db.storage.from("files").upload(path, pdf)).error).toBeNull();
    expect((await eve.db.storage.from("files").createSignedUrl(path, 60)).data).toBeNull();
    expect((await eve.db.storage.from("files").upload(`${ada.id}/planted.pdf`, pdf)).error).not.toBeNull();
    await expect(saveProfile(eve.db, { resume_path: path })).rejects.toThrow("isn't allowed");
  });

  it("removes a file once nothing points to it", async () => {
    const path = `${ada.id}/${crypto.randomUUID()}-cv.pdf`;
    await ada.db.storage.from("files").upload(path, pdf);
    await saveProfile(ada.db, { resume_path: path });
    await saveProfile(ada.db, { resume_path: null });
    expect((await ada.db.storage.from("files").createSignedUrl(path, 60)).data).toBeNull();
  });

  it("deletes everything with the account, and only that account", async () => {
    const gone = await signUp("Gone");
    await createItem(gone.db, "lab", { lab_name: "x" });
    expect((await gone.db.rpc("delete_own_account")).error).toBeNull();
    await expect(loadFolio(gone.db)).rejects.toThrow("no longer exists");
    expect((await loadFolio(ada.db)).labs).toHaveLength(1);
  });
});
