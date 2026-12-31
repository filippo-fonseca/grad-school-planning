import {
  ACTIVITY_KIND, FUNDING, LAB_PRIORITY, LAB_STATUS, PUBLICATION_STATUS, RECOMMENDER_STATUS,
} from "@/lib/schema";

/** What each edit form shows, in order. Validation lives in schema.ts. */

export type Field = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "tags" | "select" | "date" | "url" | "email" | "number" | "checkbox" | "school" | "pdf" | "image" | "logo";
  options?: readonly string[];
  placeholder?: string;
  hint?: string;
  half?: boolean;
  required?: boolean;
  rows?: number;
  /** For a school: the field that gets its website. */
  fills?: string;
};

export type FormKind = "profile" | "education" | "publication" | "activity" | "update" | "lab" | "program" | "recommender";

export const FORMS: Record<FormKind, { noun: string; fields: Field[]; defaults: Record<string, unknown> }> = {
  profile: {
    noun: "profile",
    defaults: {},
    fields: [
      { name: "avatar_path", label: "Photo", type: "image" },
      { name: "name", label: "Name", half: true },
      { name: "location", label: "Location", half: true },
      { name: "headline", label: "Headline", placeholder: "Building soft robots for cardiac surgery" },
      { name: "target_term", label: "Starting grad school", half: true, placeholder: "Fall 2028" },
      { name: "bio", label: "Bio", type: "textarea", rows: 3, hint: "Two or three sentences" },
      { name: "interests", label: "Research interests", type: "tags" },
      { name: "about", label: "About your research", type: "textarea", rows: 7, hint: "The long version. Leave a blank line between paragraphs." },
      { name: "resume_path", label: "Resume", type: "pdf" },
      { name: "emails", label: "Your emails", type: "tags", hint: "School, personal, lab. These show on your page, and each one also logs you in." },
      { name: "linkedin_url", label: "LinkedIn", type: "url", half: true, placeholder: "https://linkedin.com/in/you" },
      { name: "github_username", label: "GitHub username", half: true, placeholder: "octocat" },
      { name: "scholar_url", label: "Google Scholar", type: "url", half: true },
      { name: "website_url", label: "Website", type: "url", half: true },
      { name: "orcid", label: "ORCID iD", half: true, placeholder: "0000-0002-1825-0097" },
    ],
  },
  education: {
    noun: "school",
    defaults: {},
    fields: [
      { name: "school", label: "School", type: "school", required: true, placeholder: "Choose your school", fills: "url", hint: "Not listed? Type any name and pick it." },
      { name: "degree", label: "Degree and field", placeholder: "B.S. Mechanical Engineering" },
      { name: "start_date", label: "Started", type: "date", half: true },
      { name: "end_date", label: "Graduated, or expected", type: "date", half: true },
      { name: "details", label: "Honors, GPA, coursework", type: "textarea", rows: 3 },
      { name: "url", label: "School website", type: "url", hint: "Filled in when you pick a school. Change it if the link or logo is wrong." },
      { name: "logo_path", label: "Image", type: "logo" },
    ],
  },
  publication: {
    noun: "paper",
    defaults: { status: "published" },
    fields: [
      { name: "title", label: "Title", required: true },
      { name: "authors", label: "Authors", placeholder: "Ada Lovelace, Charles Babbage", hint: "Separate names with commas. Yours is highlighted on the page." },
      { name: "venue", label: "Journal or conference", placeholder: "Nature", half: true },
      { name: "year", label: "Year", type: "number", half: true },
      { name: "status", label: "Status", type: "select", options: PUBLICATION_STATUS, half: true, hint: "Papers that aren't out yet show under In the works" },
      { name: "doi", label: "DOI", half: true, placeholder: "10.1038/nature14539" },
      { name: "url", label: "Link to the paper", type: "url", half: true },
      { name: "code_url", label: "Link to code or data", type: "url", half: true },
      { name: "pdf_path", label: "PDF", type: "pdf" },
      { name: "logo_path", label: "Image", type: "logo" },
      { name: "tags", label: "Topics", type: "tags" },
      { name: "abstract", label: "Abstract", type: "textarea", rows: 5 },
      { name: "pinned", label: "Pin to the top", type: "checkbox" },
    ],
  },
  activity: {
    noun: "activity",
    defaults: { kind: "extracurricular" },
    fields: [
      { name: "title", label: "Role or award", required: true, placeholder: "Co-president" },
      { name: "organization", label: "Organization", half: true },
      { name: "kind", label: "Type", type: "select", options: ACTIVITY_KIND, half: true },
      { name: "start_date", label: "Started", type: "date", half: true },
      { name: "end_date", label: "Ended", type: "date", half: true, hint: "Leave empty if ongoing" },
      { name: "description", label: "What you did", type: "textarea", rows: 4 },
      { name: "url", label: "Link", type: "url" },
      { name: "logo_path", label: "Image", type: "logo" },
      { name: "tags", label: "Skills and topics", type: "tags" },
    ],
  },
  update: {
    noun: "update",
    defaults: {},
    fields: [
      { name: "body", label: "What happened?", type: "textarea", rows: 4, required: true, placeholder: "Presented our first results at the spring symposium." },
      { name: "url", label: "Link", type: "url", half: true },
      { name: "posted_on", label: "Date", type: "date", half: true, required: true },
    ],
  },
  lab: {
    noun: "lab",
    defaults: { status: "researching", priority: "target" },
    fields: [
      { name: "lab_name", label: "Lab", required: true, half: true },
      { name: "url", label: "Lab website", type: "url", half: true, hint: "Its logo comes from here" },
      { name: "pi_name", label: "Principal investigator", half: true },
      { name: "pi_email", label: "PI email", type: "email", half: true },
      { name: "university", label: "University", type: "school", half: true },
      { name: "program", label: "Program", half: true, placeholder: "PhD in Bioengineering", hint: "Labs with the same program share one entry in Chances" },
      { name: "pi_connection", label: "How you know the PI", type: "textarea", rows: 2, placeholder: "Met at a conference in October, and my advisor was their postdoc" },
      { name: "summary", label: "What they do", type: "textarea", rows: 2, hint: "A sentence or two" },
      { name: "why_fit", label: "Why it fits you", type: "textarea", rows: 3 },
      { name: "deadline", label: "Application deadline", type: "date", half: true },
      { name: "application_url", label: "Application link", type: "url", half: true },
      { name: "status", label: "Status", type: "select", options: LAB_STATUS, half: true },
      { name: "priority", label: "Priority", type: "select", options: LAB_PRIORITY, half: true },
      { name: "logo_path", label: "Image", type: "logo" },
      { name: "tags", label: "Topics", type: "tags" },
      { name: "notes", label: "Notes", type: "textarea", rows: 4 },
    ],
  },
  program: {
    noun: "program",
    defaults: { funding: "unknown" },
    fields: [
      { name: "university", label: "University", type: "school", required: true },
      { name: "name", label: "Program", required: true, placeholder: "PhD in Bioengineering" },
      { name: "url", label: "Admissions page", type: "url" },
      { name: "funding", label: "Funding", type: "select", options: FUNDING, half: true, hint: "Who pays your tuition and stipend" },
      { name: "funding_url", label: "Funding page", type: "url", half: true },
      { name: "funding_details", label: "Funding details", type: "textarea", rows: 3, placeholder: "Tuition and a stipend for five years. You teach for two terms." },
      { name: "notes", label: "Notes", type: "textarea", rows: 4, hint: "Anything your agent should know, such as rotations or people you've met there" },
    ],
  },
  recommender: {
    noun: "recommender",
    defaults: { status: "considering" },
    fields: [
      { name: "name", label: "Name", required: true, half: true },
      { name: "email", label: "Email", type: "email", half: true },
      { name: "role", label: "Title and institution" },
      { name: "relationship", label: "How they know your work", type: "textarea", rows: 2 },
      { name: "status", label: "Status", type: "select", options: RECOMMENDER_STATUS },
      { name: "photo_path", label: "Photo (optional)", type: "image", half: true },
      { name: "photo_url", label: "Or a link to a photo", type: "url", half: true, hint: "The address of the image itself, not of their page" },
    ],
  },
};
