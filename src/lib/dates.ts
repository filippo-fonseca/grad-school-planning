/** Calendar dates travel as "YYYY-MM-DD" and are never shifted by time zones. */

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(toUtc(date));

const month = (date: string) => formatDate(date, { month: "short", year: "numeric" });

export function formatRange(start: string | null, end: string | null) {
  if (start && end) return month(start) === month(end) ? month(end) : `${month(start)} to ${month(end)}`;
  if (start) return `${month(start)} to present`;
  return end ? month(end) : "";
}

export function countdown(days: number) {
  if (days < 0) return days === -1 ? "Yesterday" : `${-days} days ago`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${days} days left`;
}

export type Urgency = "past" | "urgent" | "soon" | "calm";
export const urgency = (days: number): Urgency => (days < 0 ? "past" : days <= 14 ? "urgent" : days <= 45 ? "soon" : "calm");

/** Statuses where the deadline no longer asks anything of the applicant. */
export const isSettled = (status: string) => ["submitted", "interview", "admitted", "declined"].includes(status);

/** Merges deadlines that would overlap on a timeline of the given span. */
export function clusterByDate<T extends { deadline: string }>(items: T[], from: string, spanDays: number, minGap = 0.1) {
  const sorted = items.toSorted((a, b) => a.deadline.localeCompare(b.deadline));
  const clusters: { position: number; items: T[] }[] = [];
  for (const item of sorted) {
    const position = daysBetween(from, item.deadline) / spanDays;
    const last = clusters.at(-1);
    if (last && position - last.position < minGap) last.items.push(item);
    else clusters.push({ position, items: [item] });
  }
  return clusters;
}

/** An iCalendar file with one all-day event per deadline. */
export function toIcs(labs: { id: string; lab_name: string; university: string; program: string; deadline: string | null; application_url: string | null }[], stamp: Date) {
  const escape = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  // Lines over 75 bytes must be folded. Splitting by code point keeps accents and emoji whole.
  const fold = (line: string) => {
    const lines = [""];
    for (const char of line) {
      if (Buffer.byteLength(lines.at(-1) + char) > 74) lines.push(" ");
      lines[lines.length - 1] += char;
    }
    return lines.join("\r\n");
  };
  const compact = (iso: string) => iso.replaceAll("-", "");
  const events = labs.flatMap((lab) => {
    if (!lab.deadline) return [];
    const nextDay = new Date(toUtc(lab.deadline) + 86_400_000).toISOString().slice(0, 10);
    const details = [lab.university, lab.program].filter(Boolean).join(", ");
    return [
      "BEGIN:VEVENT",
      `UID:${lab.id}@gradfolio`,
      `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
      `DTSTART;VALUE=DATE:${compact(lab.deadline)}`,
      `DTEND;VALUE=DATE:${compact(nextDay)}`,
      `SUMMARY:${escape(`Application due: ${lab.lab_name}`)}`,
      ...(details ? [`DESCRIPTION:${escape(details)}`] : []),
      ...(lab.application_url ? [`URL:${lab.application_url}`] : []),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Application due in one week", "TRIGGER:-P7D", "END:VALARM",
      "END:VEVENT",
    ];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gradfolio//Deadlines//EN", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
