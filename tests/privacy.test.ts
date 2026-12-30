import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { createItem, deleteItem, loadFolio, saveProfile, updateItem } from "@/lib/store";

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

const TABLES = ["profiles", "education", "publications", "activities", "updates", "labs", "lab_tasks", "recommenders"];
const pdf = new Blob(["%PDF-1.4"], { type: "application/pdf" });

describe("one user can't reach another's data", () => {
  let ada: { db: SupabaseClient; id: string };
  let eve: { db: SupabaseClient; id: string };
  let labId: string;

  beforeAll(async () => {
    [ada, eve] = await Promise.all([signUp("Ada"), signUp("Eve")]);
    labId = (await createItem(ada.db, "lab", { lab_name: "Ada's lab" })).id;
    await Promise.all([
      createItem(ada.db, "lab_task", { lab_id: labId, title: "Task" }),
      createItem(ada.db, "education", { school: "Yale University" }),
      createItem(ada.db, "publication", { title: "Paper" }),
      createItem(ada.db, "activity", { title: "Activity" }),
      createItem(ada.db, "update", { body: "Update" }),
      createItem(ada.db, "recommender", { name: "Recommender" }),
    ]);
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

  it("refuses edits, deletions, planted rows and tasks on someone else's lab", async () => {
    await expect(updateItem(eve.db, "lab", labId, { lab_name: "Hacked" })).rejects.toThrow("no lab");
    await expect(deleteItem(eve.db, "lab", labId)).rejects.toThrow("no lab");
    await expect(createItem(eve.db, "lab_task", { lab_id: labId, title: "x" })).rejects.toThrow("no longer exists");
    expect((await eve.db.from("labs").insert({ lab_name: "x", user_id: ada.id })).error).not.toBeNull();
    expect((await loadFolio(ada.db)).labs[0].lab_name).toBe("Ada's lab");
  });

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
