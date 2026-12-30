// Rebuilds src/data/schools.json, the list behind school suggestions and logos.
// Source: https://github.com/Hipo/university-domains-list
import { writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json";

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Download failed: ${response.status}`);

const schools = new Map();
for (const { name, domains, web_pages } of await response.json()) {
  // The website is what has a logo. Email domains often don't serve a page.
  const host = URL.parse(web_pages[0] ?? "")?.hostname.replace(/^www\d?\./, "") ?? domains[0];
  if (name && host && !schools.has(name)) schools.set(name.trim(), host.toLowerCase());
}
const rows = [...schools].sort(([a], [b]) => a.localeCompare(b, "en")).map((row) => JSON.stringify(row));
await writeFile(new URL("../src/data/schools.json", import.meta.url), `[\n${rows.join(",\n")}\n]\n`);
console.log(`${rows.length} schools`);
