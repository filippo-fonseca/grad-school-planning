import { z } from "zod";

/**
 * The single description of everything a user can store. The website's forms,
 * the server actions and the MCP tools all validate against these schemas, and
 * the `describe` texts are what an agent reads. Limits mirror the database.
 */

const text = (max: number) => z.string().trim().max(max);
const url = z
  .union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full link that starts with https://" }).max(2000)])
  .nullable();
const date = z.union([z.literal(""), z.iso.date("Enter a date as YYYY-MM-DD")]).nullable();
const email = z.union([z.literal(""), z.email("Enter a valid email address")]).nullable();
const tags = (max: number) => z.array(z.string().trim().min(1).max(60)).max(max);
const filePath = z.string().max(500).nullable();
const logoPath = filePath.describe("Custom image shown in place of the automatic logo, as a path returned by create_upload_url. Null goes back to the automatic one");

export const ACCENTS = ["evergreen", "cobalt", "plum", "rust", "ocean", "graphite"] as const;
export const PUBLICATION_STATUS = ["in_progress", "under_review", "accepted", "preprint", "published"] as const;
export const ACTIVITY_KIND = ["research", "extracurricular", "work", "teaching", "award", "project", "service"] as const;
export const LAB_STATUS = [
  "researching", "contacted", "in_conversation", "applying", "submitted", "interview", "admitted", "declined",
] as const;
export const LAB_PRIORITY = ["dream", "target", "likely"] as const;
export const FUNDING = ["unknown", "funded", "advisor_funded", "fellowship_expected", "not_guaranteed", "self_funded"] as const;
export const RECOMMENDER_STATUS = ["considering", "asked", "agreed", "submitted"] as const;

const frame = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), zoom: z.number().min(1).max(4) }).nullable()
  .describe("How the image sits in its frame. x and y are percentages, where 50 is centered and y 0 shows the top; zoom goes from 1 to 4. Null centers it");
export type Frame = NonNullable<z.infer<typeof frame>>;

export const profileInput = z.object({
  name: text(120).describe("Full name"),
  headline: text(200).describe("One line under the name, such as 'Building soft robots for cardiac surgery'"),
  location: text(120),
  target_term: text(60).describe("When they plan to start grad school, such as 'Fall 2028'"),
  bio: text(600).describe("Short introduction, two or three sentences"),
  about: text(10000).describe("Longer description of research interests and goals. Blank lines separate paragraphs"),
  interests: tags(40).describe("Research interests, shown as pills"),
  accent: z
    .union([z.enum(ACCENTS), z.string().regex(/^#[0-9a-f]{6}$/, "Use a preset or a color such as #1d4ed8")])
    .describe("Color of the page: a preset, or any color as lowercase hex such as #1d4ed8"),
  emails: z.array(z.string().trim().toLowerCase().pipe(z.email("Enter a full email address, such as you@school.edu").max(254))).max(5, "You can add up to five emails")
    .describe("Other addresses the user goes by, such as a school email. Each one also logs them in, so only add addresses that are theirs"),
  website_url: url,
  linkedin_url: url,
  scholar_url: url.describe("Google Scholar link"),
  github_username: z
    .union([z.literal(""), z.string().trim().regex(/^[A-Za-z0-9-]{1,39}$/, "Enter just the username, such as octocat")])
    .nullable(),
  github_repos: z.array(z.string().trim().regex(/^[\w.-]{1,100}$/, "Enter just the repo's name")).max(30, "You can show up to 30 repos").nullable()
    .describe("Names of the user's own public GitHub repos to show, in order. An empty list shows none, and null shows the most starred"),
  orcid: z
    .union([z.literal(""), z.string().trim().regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, "Enter an ORCID iD such as 0000-0002-1825-0097")])
    .nullable(),
  avatar_path: filePath.describe("Photo, as a path returned by create_upload_url"),
  avatar_frame: frame,
  banner_path: filePath.describe("Wide image across the top of the page, as a path returned by create_upload_url. Null shows a pattern in the page's color"),
  banner_frame: frame,
  resume_path: filePath.describe("Resume PDF, as a path returned by create_upload_url"),
  applicant_notes: text(5000).describe("Private notes for estimating chances, never shown on the page: fellowships, test scores, limits on funding or location, anything else that matters. Only what the user chose to share"),
  chances_auto_update: z.boolean().describe("Whether agents keep the chances up to date on their own. Only the user changes this, in the app"),
});

export const educationInput = z.object({
  school: text(200).min(1, "Add the school's name").describe("Full name, such as 'Yale University'. The logo is found from it"),
  degree: text(300).describe("Degree and field, such as 'B.S. Mechanical Engineering'"),
  start_date: date,
  end_date: date.describe("Graduation date, or the expected one"),
  details: text(3000).describe("Honors, GPA, thesis or relevant coursework"),
  url: url.describe("School website. Only needed when the logo isn't found from the name"),
  logo_path: logoPath,
});

export const publicationInput = z.object({
  title: text(500).min(1, "Add a title"),
  authors: text(2000).describe("Comma-separated, in order"),
  venue: text(300).describe("Journal, conference or preprint server, such as 'Nature' or 'IEEE ICRA'"),
  year: z.number().int().min(1900).max(2100).nullable(),
  status: z.enum(PUBLICATION_STATUS).describe("in_progress shows as 'Pre-Submission': still being written or not yet submitted. For under_review, venue is where it was submitted"),
  abstract: text(10000),
  tags: tags(20),
  doi: z
    .union([z.literal(""), z.string().trim().max(300).regex(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\/\S+$/i, "Enter a DOI such as 10.1038/nature14539")])
    .nullable(),
  url: url.describe("Link to the paper"),
  code_url: url.describe("Link to code or data"),
  pdf_path: filePath.describe("PDF, as a path returned by create_upload_url"),
  logo_path: logoPath,
  pinned: z.boolean().describe("Pinned papers come first"),
});

export const activityInput = z.object({
  kind: z.enum(ACTIVITY_KIND),
  title: text(300).min(1, "Add a title").describe("Role or award, such as 'Co-president'"),
  organization: text(300),
  url,
  description: text(5000),
  tags: tags(20),
  start_date: date,
  end_date: date.describe("Leave empty if ongoing"),
  logo_path: logoPath,
});

export const updateInput = z.object({
  body: text(3000).min(1, "Write something first").describe("The post, in the user's own voice"),
  url,
  posted_on: z.iso.date("Enter a date as YYYY-MM-DD"),
});

export const labInput = z.object({
  lab_name: text(300).min(1, "Add the lab's name"),
  pi_name: text(200).describe("Principal investigator"),
  pi_email: email,
  pi_connection: text(2000).describe("How the user knows this PI: met at a conference, worked together, a shared collaborator, emails exchanged. Write 'None' once the user confirms there is no connection"),
  university: text(200),
  program: text(300).describe("Degree program to apply to, such as 'PhD in Bioengineering'"),
  url: url.describe("Lab website. Its domain also provides the logo"),
  summary: text(2000).describe("One or two sentences on what the lab does"),
  why_fit: text(5000).describe("Why this lab suits the user"),
  notes: text(10000),
  tags: tags(20),
  status: z.enum(LAB_STATUS),
  priority: z.enum(LAB_PRIORITY),
  deadline: date.describe("Application deadline. Check it on the program's own site"),
  application_url: url,
  logo_path: logoPath,
});

export const programInput = z.object({
  name: text(300).min(1, "Add the program's name").describe("Degree program, such as 'PhD in Bioengineering'. Renaming it renames it on its labs"),
  university: text(200).min(1, "Add the university"),
  url: url.describe("The program's admissions page"),
  funding: z.enum(FUNDING).describe("How students there are paid, by the program's own account. funded: the university or department guarantees tuition and a stipend to everyone it admits. advisor_funded: it depends on the PI having grant money. fellowship_expected: students are expected to bring an outside fellowship or scholarship. If applying for one is only encouraged, pick what covers students without it and say so in funding_details. not_guaranteed: some students are paid and some aren't. self_funded: students pay. unknown: not checked, or not published"),
  funding_details: text(2000).describe("The terms in two or three sentences: what is covered (tuition, stipend and amount, health insurance), for how many years, teaching duties, which fellowships are expected and who can hold them. Say which year the terms are for. If nothing is published, say what you checked"),
  funding_url: url.describe("The official page that states the funding terms"),
  notes: text(5000).describe("What matters for applying here: rotations, how advisors are matched, requirements, contacts"),
});

export const labTaskInput = z.object({
  lab_id: z.uuid(),
  title: text(300).min(1, "Name the task"),
  done: z.boolean(),
  due_date: date,
});

export const recommenderInput = z.object({
  name: text(200).min(1, "Add a name"),
  role: text(300).describe("Title and institution"),
  email,
  relationship: text(1000).describe("How they know the user's work"),
  status: z.enum(RECOMMENDER_STATUS),
  photo_path: filePath.describe("Photo, as a path returned by create_upload_url"),
  photo_url: url.describe("Link straight to an image, used when no photo is uploaded"),
});

/** Each kind of item: its table, its schema, and the fields needed to create one. */
export const ITEMS = {
  education: { table: "education", schema: educationInput, required: ["school"] },
  publication: { table: "publications", schema: publicationInput, required: ["title"] },
  activity: { table: "activities", schema: activityInput, required: ["title"] },
  update: { table: "updates", schema: updateInput, required: ["body"] },
  lab: { table: "labs", schema: labInput, required: ["lab_name"] },
  program: { table: "programs", schema: programInput, required: ["name", "university"] },
  lab_task: { table: "lab_tasks", schema: labTaskInput, required: ["lab_id", "title"] },
  recommender: { table: "recommenders", schema: recommenderInput, required: ["name"] },
} as const;

export type ItemKind = keyof typeof ITEMS;

type Row<T extends z.ZodType> = z.infer<T> & { id: string };
export type Profile = z.infer<typeof profileInput>;
export type Education = Row<typeof educationInput>;
export type Publication = Row<typeof publicationInput>;
export type Activity = Row<typeof activityInput>;
export type Update = Row<typeof updateInput>;
export type LabTask = Row<typeof labTaskInput>;
export type Program = Row<typeof programInput>;
/** The database finds or creates the program from the lab's university and program name. */
export type Lab = Row<typeof labInput> & { program_id: string | null; tasks: LabTask[] };
export type Recommender = Row<typeof recommenderInput>;

export type Folio = {
  profile: Profile;
  education: Education[];
  publications: Publication[];
  activities: Activity[];
  updates: Update[];
  programs: Program[];
  labs: Lab[];
  recommenders: Recommender[];
};

/** Papers that aren't out yet. They get their own group on the page. */
export const isInTheWorks = (status: Publication["status"]) => status === "in_progress" || status === "under_review" || status === "accepted";

const LABELS: Record<string, string> = {
  in_progress: "Pre-Submission", under_review: "Under Review",
  unknown: "Funding unknown", funded: "Fully funded", advisor_funded: "Paid from PI's grants", fellowship_expected: "Outside fellowship expected",
  not_guaranteed: "Funding not guaranteed", self_funded: "Self-funded",
};

/** "in_conversation" becomes "In conversation". */
export const label = (value: string) => LABELS[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");
