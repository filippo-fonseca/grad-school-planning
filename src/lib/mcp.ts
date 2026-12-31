import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { daysBetween, isSettled } from "@/lib/dates";
import { lookupDoi } from "@/lib/doi";
import { PROMPTS } from "@/lib/prompts";
import { ITEMS, profileInput, type ItemKind } from "@/lib/schema";
import { createItem, deleteItem, loadFolio, reorderItems, saveProfile, updateItem, UserError } from "@/lib/store";
import { createTokenClient } from "@/lib/supabase/server";

export const INSTRUCTIONS = `Gradfolio is the user's private researcher profile and grad school application planner.
Call get_folio first: it returns everything on the page, with the ids that updates need. Lists come in the order the page shows them; change it with reorder_items.
Updates change only the fields you pass. Lists such as tags and interests are replaced whole, so include the entries to keep.
Write in the user's own voice and never invent accomplishments, papers, people or dates. Check deadlines on the program's official site and leave them empty when unsure.
Ask before deleting anything. To attach a PDF or photo, call create_upload_url, upload the file, then save the returned path.`;

const NOUNS: Record<ItemKind, { title: string; about: string }> = {
  education: { title: "school", about: "a school the user attends or attended, with degree and dates" },
  publication: { title: "paper", about: "a paper, preprint or manuscript in progress" },
  activity: { title: "activity", about: "research experience, a job, a club, teaching, an award or a project" },
  update: { title: "update", about: "a dated post in the profile's feed" },
  lab: { title: "target lab", about: "a lab or program the user may apply to, with its PI, deadline and status" },
  lab_task: { title: "lab task", about: "a checklist item under a target lab" },
  recommender: { title: "recommender", about: "someone who may write a recommendation letter" },
};

const FILE_TYPES = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", webp: "image/webp" } as const;

const strip = (row: object) => {
  const { user_id: _user, created_at: _created, updated_at: _updated, position: _position, ...rest } = row as Record<string, unknown>;
  void _user; void _created; void _updated; void _position;
  return rest;
};

/** Runs a tool as the calling user and turns known problems into readable answers. */
async function answer(ctx: ServerContext, work: (db: ReturnType<typeof createTokenClient>, userId: string) => Promise<unknown>) {
  try {
    const auth = ctx.http?.authInfo;
    if (!auth) throw new UserError("Not signed in.");
    const data = await work(createTokenClient(auth.token), String(auth.extra?.userId));
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
  } catch (error) {
    if (!(error instanceof UserError)) console.error("MCP tool failed", error);
    const text = error instanceof UserError ? error.message : "Something went wrong. Try again.";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

export function registerTools(server: McpServer) {
  for (const { id, title, about, text } of PROMPTS) {
    server.registerPrompt(id, { title, description: about }, () => ({ messages: [{ role: "user", content: { type: "text", text } }] }));
  }

  server.registerTool("get_folio", {
    title: "Read the whole page",
    description: "Everything the user has saved: profile, education, papers, activities, updates, target labs with their checklists, and recommenders.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, (_input, ctx) => answer(ctx, async (db) => {
    const folio = await loadFolio(db);
    return {
      profile: strip(folio.profile),
      education: folio.education.map(strip),
      publications: folio.publications.map(strip),
      activities: folio.activities.map(strip),
      updates: folio.updates.map(strip),
      labs: folio.labs.map((lab) => ({ ...strip(lab), tasks: lab.tasks.map(strip) })),
      recommenders: folio.recommenders.map(strip),
    };
  }));

  server.registerTool("list_deadlines", {
    title: "List upcoming deadlines",
    description: "Target labs that still need an application, soonest first, with the days left and unfinished tasks.",
    inputSchema: z.object({ today: z.iso.date().optional().describe("The user's local date. Defaults to today in UTC") }),
    annotations: { readOnlyHint: true },
  }, ({ today = new Date().toISOString().slice(0, 10) }, ctx) => answer(ctx, async (db) => {
    const { labs } = await loadFolio(db);
    const open = labs.filter((lab) => !isSettled(lab.status))
      .toSorted((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
    return {
      upcoming: open.flatMap(({ id, lab_name, university, status, deadline, tasks }) =>
        deadline && deadline >= today
          ? [{ id, lab_name, university, status, deadline, days_left: daysBetween(today, deadline), unfinished: tasks.filter((task) => !task.done).map((task) => task.title) }]
          : []),
      missed: open.filter((lab) => lab.deadline && lab.deadline < today).map(({ id, lab_name, deadline }) => ({ id, lab_name, deadline })),
      without_deadline: open.filter((lab) => !lab.deadline).map(({ id, lab_name }) => ({ id, lab_name })),
    };
  }));

  server.registerTool("update_profile", {
    title: "Edit the profile",
    description: "Change the name, headline, bio, interests, links or resume. Only the fields you pass change.",
    inputSchema: profileInput.partial(),
    annotations: { idempotentHint: true, destructiveHint: true },
  }, (input, ctx) => answer(ctx, async (db) => strip(await saveProfile(db, input))));

  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    const { schema, required } = ITEMS[kind];
    const { title, about } = NOUNS[kind];
    const shape = (schema as z.ZodObject).partial();
    const mask = Object.fromEntries(required.map((key) => [key, true])) as never;

    server.registerTool(`add_${kind}`, {
      title: `Add a ${title}`,
      description: `Add ${about}. Required: ${required.join(", ")}.`,
      inputSchema: shape.required(mask),
      annotations: { destructiveHint: false },
    }, (input, ctx) => answer(ctx, async (db) => strip(await createItem(db, kind, input))));

    server.registerTool(`update_${kind}`, {
      title: `Edit a ${title}`,
      description: `Edit ${about}. Only the fields you pass change.`,
      inputSchema: shape.extend({ id: z.uuid() }),
      annotations: { idempotentHint: true, destructiveHint: true },
    }, (input, ctx) => answer(ctx, async (db) => {
      const { id, ...changes } = input as { id: string };
      return strip(await updateItem(db, kind, id, changes));
    }));
  }

  server.registerTool("reorder_items", {
    title: "Reorder a list",
    description: "Set the order of one list on the page. Pass the ids in the order you want; items you leave out keep their place. Pinned papers always stay above the others. For lab tasks, pass tasks of one lab.",
    inputSchema: z.object({ kind: z.enum(Object.keys(ITEMS) as [ItemKind, ...ItemKind[]]), ids: z.array(z.uuid()).min(1).max(1000) }),
    annotations: { idempotentHint: true, destructiveHint: false },
  }, ({ kind, ids }, ctx) => answer(ctx, async (db) => ({ order: await reorderItems(db, kind, ids) })));

  server.registerTool("delete_item", {
    title: "Delete an item",
    description: "Permanently delete one item. Deleting a lab also deletes its tasks. Confirm with the user first.",
    inputSchema: z.object({ kind: z.enum(Object.keys(ITEMS) as [ItemKind, ...ItemKind[]]), id: z.uuid() }),
    annotations: { destructiveHint: true },
  }, ({ kind, id }, ctx) => answer(ctx, async (db) => ({ deleted: strip(await deleteItem(db, kind, id)) })));

  server.registerTool("add_paper_by_doi", {
    title: "Add a paper by DOI",
    description: "Look up a DOI, including arXiv DOIs, and add the paper with its title, authors, venue, year and abstract.",
    inputSchema: z.object({ doi: z.string().max(300) }),
    annotations: { destructiveHint: false, openWorldHint: true },
  }, ({ doi }, ctx) => answer(ctx, async (db) => {
    const paper = await lookupDoi(doi);
    const { publications } = await loadFolio(db);
    const existing = publications.find((item) => item.doi?.toLowerCase() === paper.doi.toLowerCase());
    if (existing) throw new UserError(`That paper is already on the page, with id ${existing.id}.`);
    return strip(await createItem(db, "publication", paper));
  }));

  server.registerTool("create_upload_url", {
    title: "Get an upload link",
    description: "Get a one-time link for uploading a file of up to 20 MB. PUT the file to upload_url with the given Content-Type, then save path in resume_path, avatar_path, banner_path, a paper's pdf_path, a recommender's photo_path, or the logo_path of a school, paper, activity or lab.",
    inputSchema: z.object({
      filename: z.string().min(1).max(200),
      type: z.enum(["pdf", "png", "jpg", "webp"]),
    }),
    annotations: { destructiveHint: false },
  }, ({ filename, type }, ctx) => answer(ctx, async (db, userId) => {
    const base = filename.replace(/\.[^.]*$/, "").replace(/[^\w-]+/g, "-").slice(0, 80) || "file";
    const path = `${userId}/${crypto.randomUUID()}-${base}.${type}`;
    const { data, error } = await db.storage.from("files").createSignedUploadUrl(path);
    if (error) throw error;
    return { upload_url: data.signedUrl, method: "PUT", content_type: FILE_TYPES[type], path };
  }));
}
