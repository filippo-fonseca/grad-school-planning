import { describe, expect, it } from "vitest";
import { clusterByDate, countdown, daysBetween, formatRange, toIcs, urgency } from "@/lib/dates";
import { fromCitation } from "@/lib/doi";
import { labInput, publicationInput } from "@/lib/schema";
import { pickRepos } from "@/lib/github-repos";
import { mergeOrder, normalize } from "@/lib/store";
import { safeNext } from "@/lib/safe-next";
import { detectVenue } from "@/lib/venues";

describe("detectVenue", () => {
  it("reads the publisher from a DOI, a link or a typed name", () => {
    expect(detectVenue({ doi: "10.1038/nature14539" })?.domain).toBe("nature.com");
    expect(detectVenue({ url: "https://ieeexplore.ieee.org/document/1" })?.domain).toBe("ieee.org");
    expect(detectVenue({ venue: "IEEE ICRA" })?.domain).toBe("ieee.org");
  });
  it("prefers the typed venue over a preprint link", () => {
    expect(detectVenue({ venue: "NeurIPS 2027", url: "https://arxiv.org/abs/1" })?.name).toBe("NeurIPS");
  });
  it("doesn't match look-alike hosts or loosely similar names", () => {
    expect(detectVenue({ url: "https://notieee.org/x" })).toBeNull();
    expect(detectVenue({ venue: "Science of Synthesis" })).toBeNull();
  });
});

describe("dates", () => {
  it("counts whole days across a daylight saving change", () => {
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });
  it("describes a deadline", () => {
    expect([-2, 0, 1, 9].map(countdown)).toEqual(["2 days ago", "Today", "Tomorrow", "9 days left"]);
    expect([-1, 14, 45, 46].map(urgency)).toEqual(["past", "urgent", "soon", "calm"]);
  });
  it("formats ranges", () => {
    expect(formatRange("2025-09-01", null)).toBe("Sep 2025 to present");
    expect(formatRange("2025-06-01", "2025-06-30")).toBe("Jun 2025");
  });
  it("groups deadlines that sit close together", () => {
    const items = ["2027-12-01", "2027-12-03", "2028-01-15"].map((deadline) => ({ deadline }));
    expect(clusterByDate(items, "2027-10-01", 120).map((c) => c.items.length)).toEqual([2, 1]);
  });
  it("writes a calendar with escaped, folded lines and exclusive end dates", () => {
    const ics = toIcs([{ id: "1", lab_name: "Soft, squishy & " + "é".repeat(60), university: "U", program: "", deadline: "2027-12-31", application_url: null }], new Date("2027-01-01T00:00:00Z"));
    expect(ics).toContain("SUMMARY:Application due: Soft\\, squishy");
    expect(ics).toContain("DTEND;VALUE=DATE:20280101");
    expect(ics).toContain("DTSTAMP:20270101T000000Z");
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });
});

describe("mergeOrder", () => {
  it("moves the given items and leaves the rest in place", () => {
    expect(mergeOrder(["a", "b", "c", "d"], ["d", "a"])).toEqual(["d", "b", "c", "a"]);
    expect(() => mergeOrder(["a", "b"], ["a", "x"])).toThrow("aren't in this list");
    expect(() => mergeOrder(["a", "b"], ["a", "a"])).toThrow("once");
  });
});

describe("pickRepos", () => {
  const repos = ["a", "Fork", "b", "c", "d"].map((name) => ({ name, html_url: "https://github.com", description: null, stargazers_count: 0, fork: name === "Fork" }));
  const names = (selection: string[] | null) => pickRepos(repos, selection).map((repo) => repo.name);
  it("shows the top three until the owner chooses", () => {
    expect(names(null)).toEqual(["a", "b", "c"]);
    expect(names([])).toEqual([]);
    expect(names(["d", "deleted", "fork"])).toEqual(["d", "Fork"]);
  });
});

describe("DOI import", () => {
  it("maps a Crossref record", () => {
    const paper = fromCitation("10.1038/nature14539", {
      title: "Deep learning", "container-title": "Nature", type: "journal-article",
      author: [{ given: "Yann", family: "LeCun" }, { literal: "A Consortium" }],
      issued: { "date-parts": [[2015, 5, 27]] },
      abstract: "<jats:title>Abstract</jats:title><jats:p>Layers &amp; more.</jats:p>",
    });
    expect(paper).toMatchObject({ title: "Deep learning", authors: "Yann LeCun, A Consortium", venue: "Nature", year: 2015, status: "published", abstract: "Layers & more." });
  });
  it("recognizes a preprint", () => {
    expect(fromCitation("10.48550/arXiv.1", { title: "X", publisher: "arXiv", issued: { "date-parts": [["2024"]] } })).toMatchObject({ status: "preprint", year: 2024 });
  });
});

describe("input", () => {
  it("rejects links that could run script", () => {
    expect(labInput.shape.url.safeParse("javascript:alert(1)").success).toBe(false);
  });
  it("stores bare DOIs and nulls, but keeps empty required text", () => {
    expect(normalize({ doi: "https://doi.org/10.1/x", url: "", venue: "" }, publicationInput)).toEqual({ doi: "10.1/x", url: null, venue: "" });
  });
});

describe("safeNext", () => {
  it("only allows paths on this site", () => {
    expect(safeNext("/oauth/consent?authorization_id=1")).toBe("/oauth/consent?authorization_id=1");
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", null]) expect(safeNext(bad)).toBe("/profile");
  });
});
