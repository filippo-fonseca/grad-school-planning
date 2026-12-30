import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { schoolDomain, suggestSchools } = await import("@/lib/schools");

describe("schoolDomain", () => {
  it.each([
    ["Yale University", "yale.edu"], ["yale", "yale.edu"], ["Yale University, School of Engineering", "yale.edu"],
    ["University of California, Berkeley", "berkeley.edu"], ["UC Berkeley", "berkeley.edu"], ["MIT", "mit.edu"],
    ["The University of Michigan", "umich.edu"], ["Universidad de Costa Rica", "ucr.ac.cr"], ["Instituto Tecnologico de Costa Rica", "itcr.ac.cr"],
    ["Politecnico di Milano", "polimi.it"], ["Johns Hopkins University", "jhu.edu"],
  ])("finds %s", (name, domain) => expect(schoolDomain(name)).toBe(domain));

  it("doesn't guess", () => {
    expect(schoolDomain("Engineers in Medicine")).toBeNull();
    expect(schoolDomain(", ,")).toBeNull();
  });
});

it("suggests names that start with the query first", () => {
  expect(suggestSchools("yale")[0]).toMatch(/yale/i);
  expect(suggestSchools("berkeley")).toContain("University of California, Berkeley");
  expect(suggestSchools("y")).toEqual([]);
});
