import { z } from "zod";
import { label, type Folio, type Lab, type Program } from "@/lib/schema";

/**
 * Estimated chances of admission, per program.
 *
 * The user's own agent does the research and fills in a worksheet: the
 * program's admission rate, and seven ratings backed by evidence. This file
 * checks the worksheet and turns it into a percentage, so the same evidence
 * always gives the same number, whichever model filled it in. The app itself
 * never calls a model.
 */

// The worksheet ---------------------------------------------------------------

/**
 * `weight` is what one point of rating does to the odds. The weights are a
 * judgment call, not fitted to admissions data. Research, and a PI who wants
 * the applicant, count most.
 */
export const FACTORS = {
  research: { name: "Research record", weight: 1.5, rate: "Papers, manuscripts and research positions. +1: a clear, sustained project with real ownership. +2: first-author work or results that stand out even among admitted students. -1: little research. -2: none." },
  academics: { name: "Academics", weight: 1.25, rate: "GPA, rigor and relevant coursework, honors. +1: clearly above this program's usual admit. -1: below it, or missing expected courses." },
  letters: { name: "Letters", weight: 1.35, rate: "Who will write, and how well they know the user's research. +1: two or more research supervisors who agreed. +2: they are also known to this faculty. -1: mostly course instructors, or fewer writers than the program asks for." },
  advisor_fit: { name: "Fit with PIs", weight: 1.35, rate: "How closely the user's actual work matches what the listed PIs publish now. +1: one strong match. +2: several strong matches. -1: a stretch. -2: nobody there does this." },
  advisor_connection: { name: "Connection to a PI", weight: 1.5, rate: "Whether a PI who could advise the user knows them. 0: no contact, which is typical. +1: a real two-way conversation, or a close shared collaborator. +2: they worked together, or the PI has said they want the user to apply. An unanswered email is 0. -1: a PI discouraged them." },
  capacity: { name: "Openings", weight: 1.25, rate: "Whether the listed PIs are taking students for this start term, with money to pay them where the program is advisor_funded. +1: at least one says yes. -1: most say no. -2: none are taking students." },
  application: { name: "Application", weight: 1.2, rate: "How ready and how tailored the application is for the time left. +1: strong drafts and requirements in hand, or an outside fellowship already won. -1: a requirement is missing, time is short, or the program expects an outside fellowship and the user has no plan for one." },
} as const;

export type FactorId = keyof typeof FACTORS;
export const FACTOR_IDS = Object.keys(FACTORS) as FactorId[];

export const BASE_RATE_KINDS = ["official_program", "official_school", "reported", "assumed"] as const;
export const BASE_RATE_LABEL: Record<(typeof BASE_RATE_KINDS)[number], string> = {
  official_program: "published by the program", official_school: "published by the wider school or university",
  reported: "reported by someone else", assumed: "assumed, no figure found",
};
export const TAKING_STUDENTS = ["yes", "no", "unknown"] as const;

const line = (max: number, min = 1) => z.string().trim().min(min).max(max);
const link = z.url({ protocol: /^https?$/, error: "Use a full link that starts with https://" }).max(2000);

const rating = z.strictObject({
  known: z.boolean().describe("False when you couldn't find out. The rating must then be 0, and the range gets wider"),
  rating: z.number().int().min(-2).max(2).describe("Compared with a typical applicant to this program, who is 0"),
  evidence: line(600, 10).describe("The specific facts behind the rating, or what is missing. Written to the user as 'you'"),
}).refine((value) => value.known || value.rating === 0, { path: ["rating"], error: "An unknown factor must have rating 0" });

export const worksheetInput = z.strictObject({
  base_rate: z.strictObject({
    percent: z.number().min(0.1).max(100).describe("Share of applicants this program admits, such as 8 for 8%"),
    kind: z.enum(BASE_RATE_KINDS).describe("official_program: the program's own figure. official_school: a figure for a wider group. reported: someone else's. assumed: none found, so you judged from similar programs"),
    year: z.number().int().min(2000).max(2100).nullable(),
    url: link.nullable().describe("Where the figure is published. Required unless assumed"),
    note: line(500, 10).describe("What the figure covers, or how you arrived at an assumed one"),
  }).refine((value) => value.kind === "assumed" || value.url, { path: ["url"], error: "Link the page with this figure, or use kind 'assumed'" }),
  factors: z.strictObject(Object.fromEntries(FACTOR_IDS.map((id) => [id, rating.describe(FACTORS[id].rate)])) as Record<FactorId, typeof rating>),
  advisors: z.array(z.strictObject({
    lab_id: z.uuid(),
    fit: z.enum(["strong", "good", "weak"]),
    knows_user: z.boolean().describe("True only for real two-way contact"),
    taking_students: z.enum(TAKING_STUDENTS).describe("For the user's start term, as the PI or program states it"),
    note: line(600, 10),
  })).max(40).describe("One entry for every lab under this program, no more and no fewer"),
  other_pis: line(1000, 20).describe("Which other PIs you checked in this program, and whether any would suit the user better. Send the better ones with suggest_pi first"),
  summary: line(800, 20).describe("Two to four plain sentences to the user: what drives this estimate and what holds it back. Don't state a percentage, because the app works it out"),
  next_steps: z.array(z.strictObject({ action: line(300, 10), factor: z.enum(FACTOR_IDS as [FactorId, ...FactorId[]]) }))
    .min(1).max(5).describe("What the user can still do to raise a rating, most useful first"),
  sources: z.array(z.strictObject({ title: line(200), url: link })).min(1).max(15).describe("Pages you opened for this estimate"),
});

export type Worksheet = z.infer<typeof worksheetInput>;

/** Rules that need the rest of the profile. Returns every problem, so an agent can fix them in one go. */
export function worksheetProblems(sheet: Worksheet, folio: Folio, program: Program): string[] {
  const problems: string[] = [];
  const labs = folio.labs.filter((lab) => lab.program_id === program.id);
  const { factors, advisors } = sheet;

  const assessed = advisors.map((advisor) => advisor.lab_id);
  for (const lab of labs) if (!assessed.includes(lab.id)) problems.push(`advisors: ${lab.lab_name} (${lab.id}) is missing.`);
  for (const id of assessed) if (!labs.some((lab) => lab.id === id)) problems.push(`advisors: no lab under this program has the id ${id}.`);
  if (new Set(assessed).size !== assessed.length) problems.push("advisors: list each lab once.");

  if (program.funding === "unknown" && !program.funding_details) problems.push("funding: not checked yet. Save it with update_program (funding, funding_details, funding_url), then call get_chances_context. If nothing is published, leave funding as unknown and say in funding_details what you checked.");
  if (!labs.length) {
    for (const id of ["advisor_fit", "advisor_connection", "capacity"] as const) {
      if (factors[id].known) problems.push(`factors.${id}: this program has no labs yet, so set known to false, or add a lab first.`);
    }
  }
  if (factors.advisor_connection.rating > 0 && !advisors.some((advisor) => advisor.knows_user)) problems.push("factors.advisor_connection: a rating above 0 needs an advisor with knows_user true.");
  if (factors.capacity.rating > 0 && !advisors.some((advisor) => advisor.taking_students === "yes")) problems.push("factors.capacity: a rating above 0 needs an advisor with taking_students 'yes'.");
  if (factors.advisor_fit.rating > 0 && !advisors.some((advisor) => advisor.fit !== "weak")) problems.push("factors.advisor_fit: a rating above 0 needs an advisor whose fit is good or strong.");
  if (factors.letters.rating > 0 && !folio.recommenders.length) problems.push("factors.letters: a rating above 0 needs recommenders on the page.");
  if (factors.research.rating > 0 && !folio.publications.length && !folio.activities.length) problems.push("factors.research: a rating above 0 needs papers or activities on the page.");
  if (factors.academics.known && !folio.education.length && !folio.profile.applicant_notes) problems.push("factors.academics: nothing about the user's studies is saved. Save it first, or set known to false.");
  if (/\d\s*(%|percent)/i.test(sheet.summary)) problems.push("summary: leave percentages out. The app adds the result.");
  return problems;
}

// The math --------------------------------------------------------------------

export type Confidence = "low" | "medium" | "high";
export type Score = { low: number; likely: number; high: number; confidence: Confidence };

const odds = (percent: number) => percent / (100 - percent);
const percent = (value: number) => (100 * value) / (1 + value);
const clamp = (value: number, max: number) => Math.min(max, Math.max(1, Math.round(value)));
const HIGHEST = 90;

const startingOdds = (sheet: Worksheet) => odds(Math.min(sheet.base_rate.percent, HIGHEST));
const effect = (id: FactorId, rating: number) => FACTORS[id].weight ** rating;

/**
 * Starts from the program's admission rate as odds, and multiplies by one
 * number per factor. Missing facts don't move the estimate, they widen the range.
 */
export function score(sheet: Worksheet): Score {
  const total = FACTOR_IDS.reduce((value, id) => value * effect(id, sheet.factors[id].rating), startingOdds(sheet));
  const unknown = FACTOR_IDS.filter((id) => !sheet.factors[id].known).length;
  const spread = 0.4 + 0.12 * unknown + { official_program: 0, official_school: 0.2, reported: 0.2, assumed: 0.4 }[sheet.base_rate.kind];
  return {
    low: clamp(percent(total * Math.exp(-spread)), HIGHEST),
    likely: clamp(percent(total), HIGHEST),
    high: clamp(percent(total * Math.exp(spread)), 95),
    confidence: spread <= 0.55 ? "high" : spread <= 0.85 ? "medium" : "low",
  };
}

/** The estimate after each factor in turn, for showing how it adds up. */
export function breakdown(sheet: Worksheet) {
  let value = startingOdds(sheet);
  return FACTOR_IDS.map((id) => {
    const before = percent(value);
    value *= effect(id, sheet.factors[id].rating);
    return { id, ...sheet.factors[id], before, after: Math.min(percent(value), HIGHEST) };
  });
}

/** The estimate if one factor went up a point, or null when it's already at the top. */
export function ifImproved(sheet: Worksheet, id: FactorId): number | null {
  const now = sheet.factors[id];
  if (now.rating >= 2) return null;
  return score({ ...sheet, factors: { ...sheet.factors, [id]: { ...now, rating: now.rating + 1 } } }).likely;
}

// Noticing changes ------------------------------------------------------------

/** What counts as an important fact: its name, a status worth showing, and a fingerprint of the rest. */
type Fact = { name: string; state?: string; print: string };
export type Snapshot = Record<string, Fact>;

function fingerprint(...values: unknown[]) {
  let hash = 2166136261;
  for (const char of JSON.stringify(values)) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0;
  return hash.toString(36);
}

/**
 * The facts that can move an estimate. Wording changes in a bio, an abstract
 * or an activity's description are left out on purpose, and so is list order.
 */
export function snapshot(folio: Folio, program: Program): Snapshot {
  const { profile } = folio;
  const facts: Snapshot = {
    "profile:interests": { name: "Research interests", print: fingerprint(profile.interests.toSorted()) },
    "profile:term": { name: "Start term", state: profile.target_term || "not set", print: "" },
    "profile:notes": { name: "Private notes", print: fingerprint(profile.applicant_notes) },
    "program:notes": { name: "Program notes", print: fingerprint(program.notes) },
  };
  // Left out until it's known, so estimates from before funding was tracked stay current.
  if (program.funding !== "unknown") facts["program:funding"] = { name: "Program funding", state: label(program.funding), print: "" };
  for (const item of folio.publications) facts[`paper:${item.id}`] = { name: `Paper “${item.title}”`, state: label(item.status), print: fingerprint(item.venue, item.authors) };
  for (const item of folio.activities) facts[`activity:${item.id}`] = { name: [item.title, item.organization].filter(Boolean).join(", "), print: fingerprint(item.title, item.organization, item.kind, item.end_date) };
  for (const item of folio.education) facts[`education:${item.id}`] = { name: item.school, print: fingerprint(item.school, item.degree, item.details, item.end_date) };
  for (const item of folio.recommenders) facts[`letter:${item.id}`] = { name: `Letter from ${item.name}`, state: label(item.status), print: fingerprint(item.role, item.relationship) };
  for (const lab of folio.labs) {
    if (lab.program_id === program.id) facts[`lab:${lab.id}`] = { name: lab.lab_name, state: label(lab.status), print: fingerprint(lab.pi_name, lab.pi_connection) };
  }
  return facts;
}

export function changesSince(before: Snapshot, now: Snapshot): string[] {
  const added = Object.keys(now).filter((key) => !before[key]).map((key) => `Added: ${now[key].name}`);
  const removed = Object.keys(before).filter((key) => !now[key]).map((key) => `Removed: ${before[key].name}`);
  const edited = Object.keys(now).flatMap((key) => {
    const [was, is] = [before[key], now[key]];
    if (!was) return [];
    if (was.state !== is.state) return [`${is.name}: ${was.state} to ${is.state}`];
    return was.print !== is.print ? [`Edited: ${is.name}`] : [];
  });
  return [...added, ...edited, ...removed];
}

// The page --------------------------------------------------------------------

export const SESSION_TRIGGERS = ["requested", "profile_changed", "plan_changed"] as const;
export const STEP_KINDS = ["research", "question", "answer", "decision", "change", "note"] as const;

export type Estimate = Score & { id: string; session_id: string; program_id: string; worksheet: Worksheet; snapshot: Snapshot; created_at: string };
export type Step = { id: number; session_id: string; kind: (typeof STEP_KINDS)[number] | "result"; body: string; created_at: string };
export type Session = {
  id: string; status: "running" | "finished" | "stopped"; trigger: (typeof SESSION_TRIGGERS)[number]; agent: string;
  reason: string; summary: string; program_ids: string[]; created_at: string; finished_at: string | null;
};
export type Suggestion = {
  id: string; program_id: string; session_id: string | null; status: "open" | "added" | "dismissed"; pi_name: string; lab_name: string;
  url: string; summary: string; reason: string; taking_students: (typeof TAKING_STUDENTS)[number]; answer: string;
};
export type ChanceRows = { estimates: Estimate[]; sessions: Session[]; steps: Step[]; suggestions: Suggestion[] };

/** Once a program has answered, there is nothing left to estimate. */
export function outcomeOf(labs: Lab[]): "admitted" | "declined" | null {
  if (labs.some((lab) => lab.status === "admitted")) return "admitted";
  return labs.length > 0 && labs.every((lab) => lab.status === "declined") ? "declined" : null;
}

/** Everything about the chances, put together from the saved rows. Estimates come newest first. */
export function buildChances(folio: Folio, rows: ChanceRows) {
  const programs = folio.programs.map((program) => {
    const labs = folio.labs.filter((lab) => lab.program_id === program.id);
    const history = rows.estimates.filter((estimate) => estimate.program_id === program.id);
    const latest = history.at(0) ?? null;
    return {
      program, labs, latest, outcome: outcomeOf(labs),
      history: history.map(({ created_at, low, likely, high }) => ({ created_at, low, likely, high })),
      changes: latest ? changesSince(latest.snapshot, snapshot(folio, program)) : [],
      suggestions: rows.suggestions.filter((suggestion) => suggestion.program_id === program.id),
    };
  }).sort((a, b) => (b.latest?.likely ?? -1) - (a.latest?.likely ?? -1));
  const started = programs.some((entry) => entry.latest);
  return {
    programs,
    sessions: rows.sessions.map((session) => ({ ...session, steps: rows.steps.filter((step) => step.session_id === session.id) })),
    autoUpdate: folio.profile.chances_auto_update,
    applicantNotes: folio.profile.applicant_notes,
    /** Programs whose number is behind the profile. Empty until the user has asked for a first calculation. */
    outdated: started ? programs.filter((entry) => !entry.outcome && (!entry.latest || entry.changes.length > 0)) : [],
    labsWithoutProgram: folio.labs.filter((lab) => !lab.program_id),
  };
}

export type Chances = ReturnType<typeof buildChances>;
export type ProgramChances = Chances["programs"][number];

/** An agent that stopped halfway leaves its session open. */
export const isActive = (session: Pick<Session, "status" | "created_at">, now: number) =>
  session.status === "running" && now - Date.parse(session.created_at) < 3 * 3_600_000;

// What agents read ------------------------------------------------------------

export const programName = (program: Pick<Program, "name" | "university">) => `${program.name}, ${program.university}`;

/** Facts the estimate needs that aren't saved yet, and where to put the answers. */
export function gaps(folio: Folio, { program, labs }: Pick<ProgramChances, "program" | "labs">): string[] {
  const { profile, education, recommenders } = folio;
  const studies = [...education.map((school) => school.details), profile.applicant_notes].join(" ");
  return [
    !/gpa|\b[0-4]\.\d|\/\s*4/i.test(studies) && "GPA isn't saved. Ask, and save it in the school's details with update_education.",
    !profile.target_term && "The start term isn't saved. Ask, and save it with update_profile (target_term).",
    recommenders.length < 3 && `Only ${recommenders.length} recommenders are saved, and most programs ask for three. Ask who else could write, and add them with add_recommender.`,
    !labs.length && `No PIs are listed for ${programName(program)}. Find candidates, ask the user which to add, and save them with add_lab using this exact university and program.`,
    ...labs.filter((lab) => !lab.pi_connection).map((lab) => `Not saved: whether the user knows ${lab.pi_name || `the PI of ${lab.lab_name}`}, or has a contact in common. Ask, and save it with update_lab (pi_connection), or 'None'.`),
    program.funding === "unknown" && !program.funding_details && "How students are funded isn't saved. Look it up on the program's own pages, and save it with update_program (funding, funding_details, funding_url).",
    program.funding === "fellowship_expected" && !/fellowship|scholarship|grfp|ndseg/i.test(profile.applicant_notes) && "This program expects an outside fellowship. Ask which ones the user holds or will apply for, and save it with update_profile (applicant_notes).",
    ["not_guaranteed", "self_funded"].includes(program.funding) && !/fund|pay|afford|stipend|tuition/i.test(profile.applicant_notes) && "This program may not pay its students. Ask whether the user would still go without funding, and save it with update_profile (applicant_notes).",
    !profile.applicant_notes && "No private notes yet. Ask once if anything off the page matters here, such as fellowships, test scores or limits on funding or location. Save it with update_profile (applicant_notes).",
  ].filter((gap) => typeof gap === "string");
}

export const GUIDE = `How to work out the user's chances in Gradfolio.

You research and judge. The app does the math from your ratings, so don't aim for a number. Programs are what people apply to. The labs under a program are the PIs who might advise them there. You need web access: without it, say so, finish the session with every program in skipped, and stop.

1. Fill the gaps first
Read all of the context, including lab notes, tasks and what the user answered before. Each program lists its gaps. If the user is here, ask about them together in one short message, and always ask who they know at each university: PIs they've met, worked with or written to, and whether their recommenders know anyone there. Save the answers where the gap says, so nobody asks twice. If the user isn't here, or doesn't know, carry on and mark that factor as not known.

2. Research each program, on its own pages first
- How many people apply and get in. Prefer the program's own figure, then the school's, then a careful third-party report. Forum posts aren't enough for a figure. If you find nothing, use kind "assumed" and explain.
- How students are admitted: by a committee, by a PI, or into rotations. This decides how much one PI matters, so rate advisor_connection lower in a committee or rotation program.
- How students are paid, from the program's own funding page: who pays, how much, for how many years, and whether an outside fellowship is expected. Save it with update_program before you estimate, then call get_chances_context. If the program expects a fellowship, find ones the user could apply for and their deadlines, and count that under application. If PIs pay from grants, whether they have money counts under capacity. Otherwise funding doesn't change the odds, so report it but don't rate it.
- Each listed PI: still there, publishing now, taking students for the user's start term.

3. Look for better PIs, before estimating
Go through the program's faculty for people who suit the user better than the ones listed. Look at recent papers, not titles. Send each good one with suggest_pi, at most three per program, with the paper that makes the match. If the user is here, show them the suggestions, talk through the trade-offs, and record each choice with answer_pi_suggestion. Don't suggest anyone they turned down. If their list changed, call get_chances_context again and estimate with the new list. If they aren't here, leave the suggestions open and estimate with the current list.

4. Rate and save
Fill in save_chance_estimate for one program at a time, with the context_version you last received. Each rating compares the user with a typical applicant to that same program, who is 0. Most ratings for most people are 0 or 1. Use +2 and -2 rarely.
- Every rating needs evidence from the page, the user or a source you opened. No evidence means known: false and rating 0.
- Don't count one fact twice. A paper belongs under research, not also under academics.
- Be as ready to rate down as up. A flattering estimate can cost someone a year.
- Never use or ask about race, ethnicity, gender, religion, disability, health, age or family. Citizenship matters only where the program publishes a rule about it or its funding, and only if the user has shared it.
If a save is refused, fix what it lists. Don't bend the evidence to get it through.

5. Keep the log as you go
Call log_chances_step with short, plain entries the user can follow later: what you looked up and found, what you asked, what they answered, what they decided and what you changed on the page. Never log passwords or private details they didn't choose to save.

6. Finish
Call finish_chances_session with a summary. Then tell the user the estimates as ranges, what changed since last time and why, how each program is funded, the PI suggestions still waiting, and the one step that would help most. Say plainly that these are rough estimates, not predictions.

If this session is an automatic update, only redo the programs listed, reuse earlier research that still holds, and don't interrupt the user with questions unless they are already talking with you.`;
