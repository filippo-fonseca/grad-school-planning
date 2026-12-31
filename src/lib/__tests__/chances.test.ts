import { describe, expect, it } from "vitest";
import { breakdown, buildChances, changesSince, FACTOR_IDS, gaps, ifImproved, score, snapshot, worksheetInput, worksheetProblems, type FactorId, type Worksheet } from "@/lib/chances";
import { sampleFolio } from "@/lib/sample";
import { sampleChances } from "@/lib/sample-chances";

const now = new Date("2027-01-01T00:00:00Z");
const folio = sampleFolio(now);
const rows = sampleChances(folio, now);
const [program] = folio.programs;
const good = rows.estimates[0].worksheet;
const rated = (ratings: Partial<Record<FactorId, number>>, base: Partial<Worksheet["base_rate"]> = {}): Worksheet => ({
  ...good, base_rate: { ...good.base_rate, ...base },
  factors: Object.fromEntries(FACTOR_IDS.map((id) => [id, { known: true, rating: ratings[id] ?? 0, evidence: "Evidence goes here." }])) as Worksheet["factors"],
});

describe("score", () => {
  it("gives a typical applicant the program's own rate", () => {
    expect(score(rated({}, { percent: 9 })).likely).toBe(9);
  });
  it("moves with the ratings and stays inside its limits", () => {
    expect(score(rated({ research: 1 })).likely).toBeGreaterThan(score(rated({})).likely);
    expect(score(rated({ research: -1 })).likely).toBeLessThan(score(rated({})).likely);
    const all = (rating: number) => Object.fromEntries(FACTOR_IDS.map((id) => [id, rating]));
    for (const percent of [0.1, 5, 50, 100]) {
      for (const rating of [-2, 0, 2]) {
        const { low, likely, high } = score(rated(all(rating), { percent }));
        expect(low).toBeGreaterThanOrEqual(1);
        expect(likely).toBeGreaterThanOrEqual(low);
        expect(high).toBeGreaterThanOrEqual(likely);
        expect(high).toBeLessThanOrEqual(95);
      }
    }
  });
  it("widens the range, but not the estimate, for what isn't known", () => {
    const sure = score(rated({}));
    const sheet = rated({});
    const unsure = score({ ...sheet, factors: { ...sheet.factors, capacity: { ...sheet.factors.capacity, known: false }, letters: { ...sheet.factors.letters, known: false } } });
    expect(unsure.likely).toBe(sure.likely);
    expect(unsure.high - unsure.low).toBeGreaterThan(sure.high - sure.low);
    expect([sure.confidence, unsure.confidence]).toEqual(["high", "medium"]);
  });
  it("adds up step by step to the same number", () => {
    const steps = breakdown(good);
    expect(steps[0].before).toBeCloseTo(9);
    expect(Math.round(steps.at(-1)!.after)).toBe(score(good).likely);
    expect(ifImproved(good, "letters")).toBeGreaterThan(score(good).likely);
    expect(ifImproved(rated({ letters: 2 }), "letters")).toBeNull();
  });
});

describe("worksheet", () => {
  const edit = (change: (sheet: Worksheet) => void) => { const copy = structuredClone(good); change(copy); return copy; };
  it("accepts the sample worksheets", () => {
    for (const estimate of rows.estimates) {
      expect(worksheetInput.safeParse(estimate.worksheet).success).toBe(true);
      expect(worksheetProblems(estimate.worksheet, folio, folio.programs.find(({ id }) => id === estimate.program_id)!)).toEqual([]);
    }
  });
  it("refuses missing factors, extra fields, unsourced figures and rated unknowns", () => {
    const bad = [
      edit((sheet) => { delete (sheet.factors as Partial<Worksheet["factors"]>).letters; }),
      edit((sheet) => { (sheet as unknown as Record<string, unknown>).chance = 80; }),
      edit((sheet) => { sheet.base_rate.url = null; }),
      edit((sheet) => { sheet.factors.capacity = { known: false, rating: 1, evidence: "Not stated anywhere." }; }),
      edit((sheet) => { sheet.factors.capacity.rating = 3; }),
      edit((sheet) => { sheet.sources = []; }),
    ];
    for (const sheet of bad) expect(worksheetInput.safeParse(sheet).success).toBe(false);
  });
  it("checks the ratings against the profile", () => {
    const problems = (change: (sheet: Worksheet) => void) => worksheetProblems(edit(change), folio, program).join(" ");
    expect(problems((sheet) => { sheet.advisors.pop(); })).toContain("Bioelastic Materials Group");
    expect(problems((sheet) => { sheet.advisors[0].lab_id = folio.labs[1].id; })).toContain("no lab under this program");
    expect(problems((sheet) => { sheet.advisors[0].knows_user = false; })).toContain("advisor_connection");
    expect(problems((sheet) => { sheet.advisors[0].taking_students = "no"; })).toContain("capacity");
    expect(problems((sheet) => { sheet.summary = "You have a 40% chance of getting in here."; })).toContain("percentages");
  });
});

describe("changes", () => {
  const before = snapshot(folio, program);
  const after = (change: (copy: typeof folio) => void) => { const copy = structuredClone(folio); change(copy); return changesSince(before, snapshot(copy, program)); };
  it("notices what matters", () => {
    expect(after((copy) => { copy.publications[2].status = "under_review"; })).toEqual(["Paper “A fatigue study of silicone actuators over ten million cycles”: Pre-Submission to Under Review"]);
    expect(after((copy) => { copy.publications.pop(); })[0]).toMatch(/^Removed: Paper/);
    expect(after((copy) => { copy.labs[0].pi_connection = "We met"; })).toEqual(["Edited: Living Machines Lab"]);
    expect(after((copy) => { copy.recommenders[1].status = "agreed"; })).toEqual(["Letter from Dr. Paul Abara: Asked to Agreed"]);
  });
  it("ignores wording, order and other programs' labs", () => {
    expect(after((copy) => {
      copy.profile.about = "New"; copy.activities[0].description = "New"; copy.publications.reverse(); copy.labs.reverse();
      copy.profile.interests.reverse(); copy.labs.find((lab) => lab.program_id !== program.id)!.pi_connection = "New";
    })).toEqual([]);
  });
  it("only calls programs out of date once there was a first calculation, and never after a decision", () => {
    expect(buildChances(folio, { estimates: [], sessions: [], steps: [], suggestions: [] }).outdated).toEqual([]);
    expect(buildChances(folio, rows).outdated).toEqual([]);
    const later = structuredClone(folio);
    later.publications.pop();
    expect(buildChances(later, rows).outdated).toHaveLength(3);
    later.labs[1].status = "admitted";
    expect(buildChances(later, rows).outdated).toHaveLength(2);
  });
  it("lists what to ask the user", () => {
    const labs = folio.labs.filter((lab) => lab.program_id === program.id);
    const asks = gaps(folio, { program, labs }).join(" ");
    expect(asks).toContain("GPA");
    expect(asks).toContain("Solberg");
    expect(asks).not.toContain("Achterberg");
  });
  it("asks for funding until it's checked, and for a fellowship where one is expected", () => {
    const asks = (funding: typeof program.funding, funding_details = "") => gaps(folio, { program: { ...program, funding, funding_details }, labs: [] }).join(" ");
    expect(asks("unknown")).toContain("funded isn't saved");
    expect(asks("unknown", "The site doesn't say.")).not.toContain("funded isn't saved");
    expect(asks("fellowship_expected")).toContain("expects an outside fellowship");
    expect(asks("funded")).not.toContain("fellowship. Ask which");
    expect(worksheetProblems(good, folio, { ...program, funding: "unknown", funding_details: "" }).join(" ")).toContain("funding: not checked yet");
  });
  it("counts new funding terms as a change, but not their wording or a program that was never checked", () => {
    const unchecked = snapshot(folio, { ...program, funding: "unknown" });
    expect(unchecked["program:funding"]).toBeUndefined();
    expect(changesSince(unchecked, before)).toEqual(["Added: Program funding"]);
    expect(changesSince(before, snapshot(folio, { ...program, funding: "fellowship_expected" }))).toEqual(["Program funding: Fully funded to Outside fellowship expected"]);
    expect(changesSince(before, snapshot(folio, { ...program, funding_details: "New wording" }))).toEqual([]);
  });
});
