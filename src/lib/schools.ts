import "server-only";
import rows from "@/data/schools.json";

/** Finds a university's website from its name, so its logo needs no link. */

const SCHOOLS = rows as [name: string, domain: string][];

// Names people actually write that the list spells differently.
const ALIASES: Record<string, string> = {
  mit: "mit.edu", caltech: "caltech.edu", cmu: "cmu.edu", ucla: "ucla.edu", ucsd: "ucsd.edu", ucsf: "ucsf.edu",
  "uc berkeley": "berkeley.edu", "uc davis": "ucdavis.edu", "uc irvine": "uci.edu", "uc san diego": "ucsd.edu",
  "uc san francisco": "ucsf.edu", "uc santa barbara": "ucsb.edu", nyu: "nyu.edu", usc: "usc.edu", upenn: "upenn.edu", penn: "upenn.edu",
  "georgia tech": "gatech.edu", "virginia tech": "vt.edu", uiuc: "illinois.edu", "ut austin": "utexas.edu",
  "university of michigan": "umich.edu", "university of wisconsin": "wisc.edu", "penn state": "psu.edu",
  "eth zurich": "ethz.ch", eth: "ethz.ch", epfl: "epfl.ch", "politecnico di milano": "polimi.it", ucl: "ucl.ac.uk", "university college london": "ucl.ac.uk",
};

const simplify = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("&", " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\bthe\b/g, "").replace(/\s+/g, " ").trim();

const byName = new Map<string, string>();
for (const [name, domain] of SCHOOLS) {
  const key = simplify(name);
  if (!byName.has(key)) byName.set(key, domain);
}

const lookup = (key: string) => ALIASES[key] ?? byName.get(key);

/** Accepts "Yale", "Yale University" and "Yale University, School of Engineering". */
export function schoolDomain(name: string): string | null {
  const parts = name.slice(0, 300).split(",");
  for (let length = parts.length; length > 0; length--) {
    const key = simplify(parts.slice(0, length).join(","));
    if (!key) continue;
    const domain = lookup(key) ?? lookup(`${key} university`) ?? lookup(`university of ${key}`);
    if (domain) return domain;
  }
  return null;
}

/** Up to eight names for a suggestion list, names that start with the query first. */
export function suggestSchools(query: string): string[] {
  const key = simplify(query);
  if (key.length < 2) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const [name] of SCHOOLS) {
    const simple = simplify(name);
    if (simple.startsWith(key)) starts.push(name);
    else if (simple.includes(` ${key}`)) contains.push(name);
  }
  return [...starts, ...contains].slice(0, 8);
}
