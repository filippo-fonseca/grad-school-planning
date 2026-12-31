import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { STEP_KINDS } from "@/lib/chances";
import {
  answerSuggestion, chancesNotice, estimateInput, finishInput, finishSession, logStep, readChances, readContext, saveEstimate, startInput, startSession, suggestInput, suggestPi,
} from "@/lib/chances-store";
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
Ask before deleting anything. To attach a PDF or photo, call create_upload_url, upload the file, then save the returned path.

Chances: the user can see estimated chances of admission for each program they're applying to. You do the research and the app does the math.
- When the user asks about their chances, or asks you to calculate or redo them, call start_chances_session. It returns everything you need and a guide. Follow the guide, and never give a percentage of your own instead.
- Always be on the lookout for changes that matter: papers, research positions, awards, GPA, recommenders, a lab's status, who they know, or the PIs and programs on their list. If the user mentions one, offer to save it. When a saved change puts the chances out of date, the answer to your edit has a "chances" field with the user's auto_update setting and what to do. get_folio has it too, so changes the user made on the website reach you as well.
- If auto_update is true, finish your edits and then bring the chances up to date once, without being asked. If it's false, don't recalculate until the user asks. Only the user can change this setting, on the Chances page.`;

const NOUNS: Record<ItemKind, { title: string; about: string }> = {
  education: { title: "school", about: "a school the user attends or attended, with degree and dates" },
  publication: { title: "paper", about: "a paper, preprint or manuscript in progress" },
  activity: { title: "activity", about: "research experience, a job, a club, teaching, an award or a project" },
  update: { title: "update", about: "a dated post in the profile's feed" },
  lab: { title: "target lab", about: "a lab or program the user may apply to, with its PI, deadline and status" },
  program: { title: "program", about: "a degree program the user is applying to. Labs join it by having the same university and program name, and a lab with a new program name creates it, so only add one by hand when it has no labs yet. It also holds how students there are funded, which you should look up on official pages and fill in" },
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

/** Adds a note to the answer when an edit has put the chances out of date. The edit counts even if that check fails. */
async function withNotice(db: ReturnType<typeof createTokenClient>, result: object) {
  const chances = await chancesNotice(db).catch((error) => { console.error("Chances check failed", error); return undefined; });
  return chances ? { ...result, chances } : result;
}

export function registerTools(server: McpServer) {
  for (const { id, title, about, text } of PROMPTS) {
    server.registerPrompt(id, { title, description: about }, () => ({ messages: [{ role: "user", content: { type: "text", text } }] }));
  }

  server.registerTool("get_folio", {
    title: "Read the whole page",
    description: "Everything the user has saved: profile, education, papers, activities, updates, programs, target labs with their checklists, and recommenders.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, (_input, ctx) => answer(ctx, async (db) => {
    const folio = await loadFolio(db);
    return withNotice(db, {
      profile: strip(folio.profile),
      education: folio.education.map(strip),
      publications: folio.publications.map(strip),
      activities: folio.activities.map(strip),
      updates: folio.updates.map(strip),
      programs: folio.programs.map(strip),
      labs: folio.labs.map((lab) => ({ ...strip(lab), tasks: lab.tasks.map(strip) })),
      recommenders: folio.recommenders.map(strip),
    });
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
    // The user decides on automatic updates, so an agent can read that setting but not change it.
    inputSchema: profileInput.omit({ chances_auto_update: true }).partial(),
    annotations: { idempotentHint: true, destructiveHint: true },
  }, (input, ctx) => answer(ctx, async (db) => withNotice(db, strip(await saveProfile(db, input)))));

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
    }, (input, ctx) => answer(ctx, async (db) => withNotice(db, strip(await createItem(db, kind, input)))));

    server.registerTool(`update_${kind}`, {
      title: `Edit a ${title}`,
      description: `Edit ${about}. Only the fields you pass change.`,
      inputSchema: shape.extend({ id: z.uuid() }),
      annotations: { idempotentHint: true, destructiveHint: true },
    }, (input, ctx) => answer(ctx, async (db) => {
      const { id, ...changes } = input as { id: string };
      return withNotice(db, strip(await updateItem(db, kind, id, changes)));
    }));
  }

  server.registerTool("reorder_items", {
    title: "Reorder a list",
    description: "Set the order of one list on the page. Pass the ids in the order you want; items you leave out keep their place. Pinned papers always stay above the others. For lab tasks, pass tasks of one lab.",
    inputSchema: z.object({ kind: z.enum(Object.keys(ITEMS) as [ItemKind, ...ItemKind[]]).exclude(["program"]), ids: z.array(z.uuid()).min(1).max(1000) }),
    annotations: { idempotentHint: true, destructiveHint: false },
  }, ({ kind, ids }, ctx) => answer(ctx, async (db) => ({ order: await reorderItems(db, kind, ids) })));

  server.registerTool("delete_item", {
    title: "Delete an item",
    description: "Permanently delete one item. Deleting a lab also deletes its tasks. Deleting a program also deletes its estimates. Confirm with the user first.",
    inputSchema: z.object({ kind: z.enum(Object.keys(ITEMS) as [ItemKind, ...ItemKind[]]), id: z.uuid() }),
    annotations: { destructiveHint: true },
  }, ({ kind, id }, ctx) => answer(ctx, async (db) => withNotice(db, { deleted: strip(await deleteItem(db, kind, id)) })));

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
    return withNotice(db, strip(await createItem(db, "publication", paper)));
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

  registerChancesTools(server);
}

function registerChancesTools(server: McpServer) {
  server.registerTool("get_chances", {
    title: "Read the chances",
    description: "The user's programs with their latest estimated chances, what has changed since, PI suggestions, recent calculation sessions and the auto_update setting. To calculate, use start_chances_session.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, (_input, ctx) => answer(ctx, readChances));

  server.registerTool("start_chances_session", {
    title: "Start calculating chances",
    description: "Always the first step when calculating or updating chances of admission. Opens a logged session and returns the guide to follow, everything about the applicant, and each program with its labs, gaps, earlier estimate and context_version. Stops any older unfinished session.",
    inputSchema: startInput,
    annotations: { destructiveHint: false },
  }, (input, ctx) => answer(ctx, (db) => startSession(db, input)));

  server.registerTool("get_chances_context", {
    title: "Read the context again",
    description: "The current applicant and program facts for an open session, with new context_versions. Call it after anything on the page changed during the session.",
    inputSchema: z.strictObject({ session_id: z.uuid() }),
    annotations: { readOnlyHint: true },
  }, ({ session_id }, ctx) => answer(ctx, (db) => readContext(db, session_id)));

  server.registerTool("log_chances_step", {
    title: "Log a step",
    description: "Add one entry to the session's log, which the user reads on the Chances page. Results are logged for you.",
    inputSchema: z.strictObject({
      session_id: z.uuid(),
      kind: z.enum(STEP_KINDS).describe("research: what you looked up and found. question: what you asked the user. answer: what they said. decision: what they chose. change: what you changed on the page. note: anything else"),
      text: z.string().trim().min(5).max(1000).describe("One or two plain sentences"),
    }),
    annotations: { destructiveHint: false },
  }, ({ session_id, kind, text }, ctx) => answer(ctx, (db) => logStep(db, session_id, kind, text)));

  server.registerTool("suggest_pi", {
    title: "Suggest another PI",
    description: "Suggest a PI in one of the session's programs who may suit the user better than the ones listed. It waits on the Chances page until the user answers. It doesn't change their list.",
    inputSchema: suggestInput,
    annotations: { destructiveHint: false },
  }, (input, ctx) => answer(ctx, (db) => suggestPi(db, input)));

  server.registerTool("answer_pi_suggestion", {
    title: "Record the user's answer to a suggestion",
    description: "Only after the user has decided. 'added' puts the PI on their list as a new lab under the same program. 'dismissed' keeps them from being suggested again.",
    inputSchema: z.strictObject({ id: z.uuid(), decision: z.enum(["added", "dismissed"]), answer: z.string().trim().max(1000).optional().describe("What the user said, if they gave a reason") }),
    annotations: { destructiveHint: false },
  }, ({ id, decision, answer: said }, ctx) => answer(ctx, async (db) => withNotice(db, await answerSuggestion(db, id, decision, said))));

  server.registerTool("save_chance_estimate", {
    title: "Save one program's worksheet",
    description: "Save the filled-in worksheet for one program. The app checks it, works out the percentage and range, and logs the result. If it's refused, nothing is saved and the answer lists what to fix. Saving again in the same session replaces it.",
    inputSchema: estimateInput,
    annotations: { idempotentHint: true, destructiveHint: false },
  }, (input, ctx) => answer(ctx, (db) => saveEstimate(db, input)));

  server.registerTool("finish_chances_session", {
    title: "Finish the session",
    description: "Close the session with a summary for the log. Every program in it needs a saved estimate, or a reason in skipped.",
    inputSchema: finishInput,
    annotations: { destructiveHint: false },
  }, (input, ctx) => answer(ctx, (db) => finishSession(db, input)));
}
