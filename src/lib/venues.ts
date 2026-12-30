/** Recognizes who published a paper, for its icon and color. */

export type Venue = { name: string; short: string; domain: string; color: string };

const v = (name: string, short: string, domain: string, color: string): Venue => ({ name, short, domain, color });

const VENUES = {
  nature: v("Nature Portfolio", "N", "nature.com", "#c8102e"),
  science: v("Science", "Sci", "science.org", "#b31b1b"),
  cell: v("Cell Press", "Cell", "cell.com", "#007dbc"),
  ieee: v("IEEE", "IEEE", "ieee.org", "#00629b"),
  acm: v("ACM", "ACM", "acm.org", "#0085ca"),
  arxiv: v("arXiv", "arX", "arxiv.org", "#b31b1b"),
  biorxiv: v("bioRxiv", "bioR", "biorxiv.org", "#bd2736"),
  medrxiv: v("medRxiv", "medR", "medrxiv.org", "#0a6ebd"),
  elsevier: v("Elsevier", "Els", "sciencedirect.com", "#e9711c"),
  springer: v("Springer", "Spr", "springer.com", "#0176c3"),
  wiley: v("Wiley", "W", "wiley.com", "#1c1d1e"),
  pnas: v("PNAS", "PNAS", "pnas.org", "#1b4d8c"),
  plos: v("PLOS", "PLOS", "plos.org", "#3c63af"),
  aps: v("American Physical Society", "APS", "aps.org", "#2d3a8c"),
  acs: v("ACS Publications", "ACS", "acs.org", "#0039a6"),
  nejm: v("NEJM", "NEJM", "nejm.org", "#a6192e"),
  aha: v("American Heart Association", "AHA", "ahajournals.org", "#c10e21"),
  oup: v("Oxford University Press", "OUP", "oup.com", "#002147"),
  iop: v("IOP Publishing", "IOP", "iop.org", "#d0021b"),
  mdpi: v("MDPI", "MDPI", "mdpi.com", "#4f5671"),
  frontiers: v("Frontiers", "Fr", "frontiersin.org", "#d54449"),
  elife: v("eLife", "eL", "elifesciences.org", "#087acc"),
  asme: v("ASME", "ASME", "asme.org", "#0066b3"),
  openreview: v("OpenReview", "OR", "openreview.net", "#8c1b13"),
  neurips: v("NeurIPS", "NIPS", "neurips.cc", "#6b3fa0"),
} satisfies Record<string, Venue>;

type Key = keyof typeof VENUES;

const DOI_PREFIX: Record<string, Key> = {
  "10.1038": "nature", "10.1126": "science", "10.1109": "ieee", "10.1145": "acm", "10.48550": "arxiv",
  "10.1101": "biorxiv", "10.1016": "elsevier", "10.1007": "springer", "10.1002": "wiley", "10.1073": "pnas",
  "10.1371": "plos", "10.1103": "aps", "10.1021": "acs", "10.1056": "nejm", "10.1161": "aha", "10.1093": "oup",
  "10.1088": "iop", "10.3390": "mdpi", "10.3389": "frontiers", "10.7554": "elife", "10.1115": "asme",
};

const NAME_PATTERN: [RegExp, Key][] = [
  [/\bmedrxiv\b/i, "medrxiv"], [/\bbiorxiv\b/i, "biorxiv"], [/\barxiv\b/i, "arxiv"],
  [/\b(ieee|icra|iros|embc)\b/i, "ieee"], [/\b(acm|siggraph|chi)\b/i, "acm"],
  [/\b(neurips|nips)\b/i, "neurips"], [/\b(iclr|openreview)\b/i, "openreview"],
  [/^(nature\b|npj\b|scientific reports)/i, "nature"], [/^(science|science (advances|robotics|translational medicine|immunology|signaling))$/i, "science"],
  [/^cell\b/i, "cell"], [/\bpnas\b|proceedings of the national academy of sciences/i, "pnas"], [/\bplos\b/i, "plos"],
  [/^(physical review|phys\. rev)/i, "aps"], [/new england journal/i, "nejm"], [/^circulation\b/i, "aha"],
  [/\basme\b/i, "asme"], [/^elife$/i, "elife"], [/^frontiers in/i, "frontiers"],
];

export function domainOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

const isWithin = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

export function detectVenue(paper: { doi?: string | null; url?: string | null; venue?: string }): Venue | null {
  // The venue the person typed is the most specific signal: a preprint later
  // accepted at a conference may still link to arXiv.
  const byName = NAME_PATTERN.find(([pattern]) => pattern.test(paper.venue?.trim() ?? ""));
  if (byName) return VENUES[byName[1]];

  const prefix = paper.doi?.split("/")[0];
  if (prefix && DOI_PREFIX[prefix]) return VENUES[DOI_PREFIX[prefix]];

  const host = domainOf(paper.url);
  if (host) return Object.values(VENUES).find((venue) => isWithin(host, venue.domain)) ?? null;
  return null;
}
