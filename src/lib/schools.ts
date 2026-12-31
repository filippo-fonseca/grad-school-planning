import "server-only";
import rows from "@/data/schools.json";

/** Finds a university's website from its name, so its logo needs no link. */

const SCHOOLS = (rows as [name: string, host: string][]).map(([name, host]) => ({ name, host, domain: host.replace(/^www\d?\./, "") }));

export type SchoolMatch = { name: string; website: string };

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
for (const { name, domain } of SCHOOLS) {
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
export function suggestSchools(query: string): SchoolMatch[] {
  const key = simplify(query);
  if (key.length < 2) return [];
  const starts: typeof SCHOOLS = [];
  const contains: typeof SCHOOLS = [];
  for (const school of SCHOOLS) {
    const simple = simplify(school.name);
    if (simple.startsWith(key)) starts.push(school);
    else if (simple.includes(` ${key}`)) contains.push(school);
  }
  // "MIT" and "UC Berkeley" are short forms, not the start of a listed name.
  const short = SCHOOLS.find(({ domain }) => domain.replace(/^web\./, "") === ALIASES[key]);
  return [...new Set([...(short ? [short] : []), ...starts, ...contains])].slice(0, 8).map(({ name, host }) => ({ name, website: `https://${host}` }));
}

/** The website of a name typed by hand, or null when the list has no match. */
export function schoolWebsite(name: string): string | null {
  const domain = schoolDomain(name);
  const host = domain && (SCHOOLS.find((school) => school.domain === domain)?.host ?? domain);
  return host ? `https://${host}` : null;
}
