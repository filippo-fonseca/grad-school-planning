import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  ITEMS, profileInput, type Folio, type ItemKind, type Lab, type LabTask, type Profile,
} from "@/lib/schema";

/**
 * All reads and writes go through here, for the website and for MCP agents
 * alike. The client passed in carries the user's token, so row level security
 * decides what is visible. There is deliberately no user id parameter.
 */

/** An error whose message is safe and useful to show to the person. */
export class UserError extends Error {}

const FILE_COLUMNS = ["avatar_path", "banner_path", "resume_path", "pdf_path", "photo_path", "logo_path"] as const;

type Values = Record<string, unknown>;

/** Choices that only make sense for the value they were made for. */
const TIED = { avatar_path: "avatar_frame", banner_path: "banner_frame", github_username: "github_repos" };

/** Empty optional fields are stored as null, and a DOI link as the bare DOI. */
export function normalize(values: Values, schema: z.ZodObject): Values {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      if (key === "doi" && typeof value === "string") {
        value = value.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "");
      }
      const nullable = schema.shape[key]?.safeParse(null).success;
      return [key, value === "" && nullable ? null : value];
    }),
  );
}

function parse(schema: z.ZodObject, input: unknown): Values {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.length ? `${issue.path.join(".")}: ` : "";
    throw new UserError(`${field}${issue.message}`);
  }
  return normalize(result.data, schema);
}

export function check(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code === "23514" && error.message.includes("_dates_check")) throw new UserError("The end date is before the start date.");
  if (error.code === "23514") throw new UserError("One of those values isn't allowed. Check the dates, links and files.");
  if (error.code === "23503") throw new UserError("That lab no longer exists.");
  if (error.code === "23505" && error.message.includes("programs_identity")) throw new UserError("That program is already on your list.");
  console.error("Database error", error);
  throw new UserError("Something went wrong while talking to the database. Try again.");
}

// Lists keep the order their owner chose. New items go first, except tasks and recommenders, which go last.
export async function loadFolio(db: SupabaseClient): Promise<Folio> {
  const [profile, education, publications, activities, updates, programs, labs, tasks, recommenders] = await Promise.all([
    db.from("profiles").select("*").maybeSingle(),
    db.from("education").select("*")
      .order("position", { nullsFirst: true })
      .order("end_date", { ascending: false, nullsFirst: true })
      .order("start_date", { ascending: false, nullsFirst: false })
      .order("created_at"),
    db.from("publications").select("*")
      .order("pinned", { ascending: false })
      .order("position", { nullsFirst: true })
      .order("year", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false }),
    db.from("activities").select("*")
      .order("position", { nullsFirst: true })
      .order("end_date", { ascending: false, nullsFirst: true })
      .order("start_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    db.from("updates").select("*")
      .order("position", { nullsFirst: true })
      .order("posted_on", { ascending: false })
      .order("created_at", { ascending: false }),
    db.from("programs").select("*").order("university").order("name"),
    db.from("labs").select("*").order("position", { nullsFirst: true }).order("deadline", { nullsFirst: false }).order("created_at"),
    db.from("lab_tasks").select("*").order("position", { nullsFirst: false }).order("created_at").order("id"),
    db.from("recommenders").select("*").order("position", { nullsFirst: false }).order("created_at"),
  ]);
  for (const result of [profile, education, publications, activities, updates, programs, labs, tasks, recommenders]) check(result.error);
  if (!profile.data) throw new UserError("This account no longer exists.");

  const tasksByLab = Map.groupBy((tasks.data ?? []) as LabTask[], (task) => task.lab_id);
  return {
    profile: profile.data as Profile,
    education: education.data ?? [],
    publications: publications.data ?? [],
    activities: activities.data ?? [],
    updates: updates.data ?? [],
    programs: programs.data ?? [],
    labs: ((labs.data ?? []) as Omit<Lab, "tasks">[]).map((lab) => ({ ...lab, tasks: tasksByLab.get(lab.id) ?? [] })),
    recommenders: recommenders.data ?? [],
  };
}

export async function saveProfile(db: SupabaseClient, input: unknown) {
  const values = parse(profileInput.partial(), input);
  const { data: before, error: readError } = await db.from("profiles").select("*").single();
  check(readError);
  if (!Object.keys(values).length) return before as Profile;
  for (const [source, choice] of Object.entries(TIED)) {
    if (source in values && values[source] !== before[source] && !(choice in values)) values[choice] = null;
  }
  // PostgREST wants a filter on every update. Row level security already limits it to one row.
  const { data, error } = await db.from("profiles").update(values).eq("user_id", before.user_id).select().single();
  check(error);
  await removeReplacedFiles(db, before, data);
  return data as Profile;
}

export async function createItem(db: SupabaseClient, kind: ItemKind, input: unknown) {
  const { table, schema, required } = ITEMS[kind];
  const mask = Object.fromEntries(required.map((key) => [key, true]));
  const values = parse((schema as z.ZodObject).partial().required(mask as never), input);
  const { data, error } = await db.from(table).insert(values).select().single();
  check(error);
  return data as Values & { id: string };
}

export async function updateItem(db: SupabaseClient, kind: ItemKind, id: string, input: unknown) {
  const { table, schema } = ITEMS[kind];
  const values = parse((schema as z.ZodObject).partial(), input);
  const before = await readItem(db, kind, id);
  if (!Object.keys(values).length) return before as Values & { id: string };
  const { data, error } = await db.from(table).update(values).eq("id", id).select().single();
  check(error);
  await removeReplacedFiles(db, before, data);
  return data as Values & { id: string };
}

export async function deleteItem(db: SupabaseClient, kind: ItemKind, id: string) {
  const before = await readItem(db, kind, id);
  if (kind === "program") {
    const { data: labs, error: labsError } = await db.from("labs").select("lab_name").eq("program_id", id);
    check(labsError);
    if (labs?.length) throw new UserError(`These labs are under this program: ${labs.map((lab) => lab.lab_name).join(", ")}. Delete them or change their program first.`);
  }
  const { error } = await db.from(ITEMS[kind].table).delete().eq("id", id);
  check(error);
  await removeReplacedFiles(db, before, {});
  return before;
}

/** Puts the given items in this order. Items of the same list that are left out stay where they are. */
export async function reorderItems(db: SupabaseClient, kind: ItemKind, input: unknown) {
  const parsed = z.array(z.uuid()).min(1).max(1000).safeParse(input);
  if (!parsed.success) throw new UserError("Pass the ids of the items, in order.");
  const ids = parsed.data;
  const folio = await loadFolio(db);
  const list: { id: string }[] = {
    education: folio.education,
    publication: folio.publications,
    activity: folio.activities,
    update: folio.updates,
    lab: folio.labs,
    lab_task: folio.labs.find((lab) => lab.tasks.some((task) => task.id === ids[0]))?.tasks ?? [],
    recommender: folio.recommenders,
    program: [], // Sorted by chances, so there is no order to save.
  }[kind];
  const order = mergeOrder(list.map((item) => item.id), ids);
  const { error } = await db.rpc("reorder_items", { item_table: ITEMS[kind].table, ids: order });
  check(error);
  return order;
}

export function mergeOrder(current: string[], ids: string[]) {
  const moved = new Set(ids);
  if (moved.size !== ids.length) throw new UserError("Each id can only appear once.");
  if (ids.some((id) => !current.includes(id))) throw new UserError("Some of those items aren't in this list anymore. Reload and try again.");
  let next = 0;
  return current.map((id) => (moved.has(id) ? ids[next++] : id));
}

async function readItem(db: SupabaseClient, kind: ItemKind, id: string): Promise<Values> {
  if (!z.uuid().safeParse(id).success) throw new UserError("That id isn't valid.");
  const { data, error } = await db.from(ITEMS[kind].table).select("*").eq("id", id).maybeSingle();
  check(error);
  if (!data) throw new UserError(`There is no ${kind.replace("_", " ")} with that id.`);
  return data;
}

async function removeReplacedFiles(db: SupabaseClient, before: Values, after: Values) {
  const stale = FILE_COLUMNS.map((column) => (before[column] !== after[column] ? before[column] : null)).filter(
    (path): path is string => typeof path === "string",
  );
  if (stale.length) await db.storage.from("files").remove(stale);
}
