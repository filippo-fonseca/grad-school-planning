import { z } from "zod";
import { normalize, UserError } from "@/lib/store";
import { publicationInput } from "@/lib/schema";

const csl = z.object({
  title: z.union([z.string(), z.array(z.string())]).optional(),
  author: z.array(z.object({ given: z.string().optional(), family: z.string().optional(), literal: z.string().optional() })).optional(),
  "container-title": z.union([z.string(), z.array(z.string())]).optional(),
  publisher: z.string().optional(),
  type: z.string().optional(),
  issued: z.object({ "date-parts": z.array(z.array(z.union([z.number(), z.string(), z.null()]))).optional() }).optional(),
  abstract: z.string().optional(),
});

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
const plain = (value: string) =>
  value
    .replace(/<jats:title>.*?<\/jats:title>/gs, "")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

/** Turns the citation record behind a DOI into the fields of a publication. */
export function fromCitation(doi: string, record: unknown) {
  const work = csl.parse(record);
  const venue = plain(first(work["container-title"]) || work.publisher || "");
  const year = Number(work.issued?.["date-parts"]?.[0]?.[0]) || null;
  return {
    title: plain(first(work.title)).slice(0, 500),
    authors: (work.author ?? [])
      .map((author) => author.literal ?? [author.given, author.family].filter(Boolean).join(" "))
      .filter(Boolean).join(", ").slice(0, 2000),
    venue: venue.slice(0, 300),
    year,
    status: /rxiv/i.test(venue) || work.type === "posted-content" ? ("preprint" as const) : ("published" as const),
    abstract: plain(work.abstract ?? "").slice(0, 10000),
    doi,
    url: `https://doi.org/${doi}`,
  };
}

/** Looks a DOI up at doi.org, which covers Crossref and DataCite (arXiv included). */
export async function lookupDoi(input: string) {
  const parsed = publicationInput.shape.doi.safeParse(input.trim());
  const doi = parsed.success && parsed.data ? String(normalize({ doi: parsed.data }, publicationInput).doi) : null;
  if (!doi) throw new UserError("That doesn't look like a DOI. It should start with 10. and contain a slash.");

  let response: Response;
  try {
    response = await fetch(`https://doi.org/${encodeURI(doi)}`, {
      headers: { Accept: "application/vnd.citationstyles.csl+json" },
      signal: AbortSignal.timeout(10_000),
      next: { revalidate: 86_400 },
    });
  } catch {
    throw new UserError("Couldn't reach doi.org. Try again, or fill in the details by hand.");
  }
  if (response.status === 404) throw new UserError("No paper is registered under that DOI.");
  try {
    if (!response.ok) throw new Error(`doi.org answered ${response.status}`);
    return fromCitation(doi, await response.json());
  } catch {
    throw new UserError("doi.org has no readable record for that paper. Fill in the details by hand.");
  }
}
