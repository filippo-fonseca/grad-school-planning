"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { answerSuggestion } from "@/lib/chances-store";
import { lookupDoi } from "@/lib/doi";
import { ITEMS, type ItemKind } from "@/lib/schema";
import { createItem, deleteItem, reorderItems, saveProfile, updateItem, UserError } from "@/lib/store";
import { createClient, getUser } from "@/lib/supabase/server";

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(work: () => Promise<T>): Promise<Result<T>> {
  if (!(await getUser())) return { ok: false, error: "You've been logged out. Log in again to save this." };
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

/** Both pages show the same labs and profile. */
function refresh() {
  revalidatePath("/profile");
  revalidatePath("/chances");
}

// Server actions are public endpoints, so the kind can't be trusted to be one of ours.
function known(kind: ItemKind) {
  if (!Object.hasOwn(ITEMS, kind)) throw new UserError("Unknown kind of item.");
  return kind;
}

export async function saveProfileAction(input: unknown) {
  return run(async () => {
    await saveProfile(await createClient(), input);
    refresh();
    return null;
  });
}

export async function saveItemAction(kind: ItemKind, id: string | null, input: unknown) {
  return run(async () => {
    const db = await createClient();
    if (id) await updateItem(db, known(kind), id, input);
    else await createItem(db, known(kind), input);
    refresh();
    return null;
  });
}

const STARTER_TASKS = [
  "Email the PI", "Statement of purpose", "Tailor CV", "Request transcripts", "Confirm recommendation letters", "Submit application",
];

export async function addStarterTasksAction(labId: string) {
  return run(async () => {
    const db = await createClient();
    // One at a time, so the list keeps this order.
    for (const title of STARTER_TASKS) await createItem(db, "lab_task", { lab_id: labId, title });
    refresh();
    return null;
  });
}

export async function deleteItemAction(kind: ItemKind, id: string) {
  return run(async () => {
    await deleteItem(await createClient(), known(kind), id);
    refresh();
    return null;
  });
}

export async function answerSuggestionAction(id: string, decision: "added" | "dismissed") {
  return run(async () => {
    await answerSuggestion(await createClient(), id, decision);
    refresh();
    return null;
  });
}

export async function reorderAction(kind: ItemKind, ids: string[]) {
  return run(async () => {
    await reorderItems(await createClient(), known(kind), ids);
    revalidatePath("/profile");
    return null;
  });
}

export async function lookupDoiAction(doi: string) {
  return run(() => lookupDoi(doi));
}

export async function revokeAgentAction(form: FormData) {
  const supabase = await createClient();
  await supabase.auth.oauth.revokeGrant({ clientId: String(form.get("client_id")) });
  revalidatePath("/settings");
}

export async function deleteAccountAction() {
  const result = await run(async () => {
    const db = await createClient();
    const user = (await getUser())!;
    // Files go first: once the account is gone, nobody is allowed to remove them.
    for (;;) {
      const { data, error } = await db.storage.from("files").list(user.id, { limit: 1000 });
      if (error) throw error;
      if (!data.length) break;
      const { error: removeError } = await db.storage.from("files").remove(data.map((file) => `${user.id}/${file.name}`));
      if (removeError) throw removeError;
    }
    const { error } = await db.rpc("delete_own_account");
    if (error) throw error;
    await db.auth.signOut({ scope: "local" });
    return null;
  });
  if (!result.ok) return result;
  redirect("/");
}
