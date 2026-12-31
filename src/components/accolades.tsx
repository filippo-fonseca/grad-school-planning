"use client";

import { ArrowUpRight, Code2, Download, FileText, Pin } from "lucide-react";
import { StatusSelect } from "@/components/status-select";
import { useState, type ReactNode } from "react";
import { AddButton, EditButton, useEditor } from "@/components/editor";
import { Empty, Paragraphs, Section, Tags } from "@/components/section";
import { Sortable } from "@/components/sortable";
import { SiteIcon, initials, schoolMark } from "@/components/site-icon";
import { formatDate, formatRange } from "@/lib/dates";
import { isInTheWorks, label, PUBLICATION_STATUS, type Activity, type Education, type Publication, type Update } from "@/lib/schema";
import { detectVenue, domainOf } from "@/lib/venues";

export function PdfFrame({ path, title }: { path: string; title: string }) {
  return <iframe src={`/api/files/${path}`} title={title} loading="lazy" className="h-[min(75vh,44rem)] w-full rounded-xl border border-line bg-sunken" />;
}

/** The author list, with the page owner's name in bold. */
function Authors({ authors, owner }: { authors: string; owner: string }) {
  const surname = owner.trim().split(/\s+/).at(-1)?.toLowerCase();
  const initial = owner.trim()[0]?.toLowerCase();
  return authors.split(/,\s*/).filter(Boolean).map((author, index) => {
    const words = author.toLowerCase().split(/\s+/);
    const isOwner = Boolean(surname) && words.includes(surname!) && words.some((word) => word !== surname && word[0] === initial);
    return <span key={index}>{index > 0 && ", "}{isOwner ? <strong className="font-semibold text-ink">{author}</strong> : author}</span>;
  });
}

function Paper({ paper, owner, handle }: { paper: Publication; owner: string; handle: ReactNode }) {
  const [showPdf, setShowPdf] = useState(false);
  const venue = detectVenue(paper);
  const link = paper.url ?? (paper.doi ? `https://doi.org/${paper.doi}` : null);
  const domain = venue?.domain ?? domainOf(paper.url);

  return (
    <>
      {handle}
      <div className="flex gap-4">
        <SiteIcon path={paper.logo_path} domain={domain} fallback={venue?.short ?? initials(paper.venue || paper.title)} color={venue?.color} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-snug font-semibold wrap-anywhere">
            {link ? <a href={link} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline hover:underline-offset-4">{paper.title}</a> : paper.title}
          </h3>
          {paper.authors && <p className="mt-1 text-sm text-pretty text-muted"><Authors authors={paper.authors} owner={owner} /></p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {paper.venue && <span className="font-medium">{paper.venue}</span>}
            {paper.year && <span className="text-muted tabular-nums">{paper.year}</span>}
            {paper.status !== "published" && <StatusSelect kind="publication" id={paper.id} name={paper.title} status={paper.status} options={PUBLICATION_STATUS} />}
            {paper.pinned && <span className="pill"><Pin className="size-3" />Pinned</span>}
          </div>
        </div>
        <EditButton kind="publication" item={paper} name={paper.title} />
      </div>
      {paper.abstract && (
        <details className="mt-4 text-[0.9375rem]">
          <summary className="w-fit text-sm font-medium text-muted hover:text-ink">Abstract</summary>
          <Paragraphs text={paper.abstract} className="mt-2 max-w-prose" />
        </details>
      )}
      {(paper.tags.length > 0 || link || paper.pdf_path || paper.code_url) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Tags tags={paper.tags} />
          <div className="flex flex-wrap gap-2">
            {link && <a className="btn" href={link} target="_blank" rel="noreferrer">Read<ArrowUpRight className="size-4" /></a>}
            {paper.pdf_path && (
              <>
                <button type="button" className="btn" aria-expanded={showPdf} onClick={() => setShowPdf(!showPdf)}><FileText className="size-4" />{showPdf ? "Hide PDF" : "View PDF"}</button>
                <a className="btn" href={`/api/files/${paper.pdf_path}?download`} aria-label={`Download the PDF of ${paper.title}`} title="Download PDF"><Download className="size-4" /></a>
              </>
            )}
            {paper.code_url && <a className="btn" href={paper.code_url} target="_blank" rel="noreferrer"><Code2 className="size-4" />Code</a>}
          </div>
        </div>
      )}
      {showPdf && paper.pdf_path && <div className="mt-4"><PdfFrame path={paper.pdf_path} title={paper.title} /></div>}
    </>
  );
}

export function Papers({ papers, owner }: { papers: Publication[]; owner: string }) {
  const editable = useEditor();
  if (!papers.length && !editable) return null;
  const groups = [
    { name: "Published", list: papers.filter((paper) => !isInTheWorks(paper.status)) },
    { name: "In the works", list: papers.filter((paper) => isInTheWorks(paper.status)) },
  ].filter((group) => group.list.length);
  return (
    <Section id="papers" title="Papers" action={
      <div className="flex gap-2">
        <AddButton kind="publication" start={{ status: "in_progress" }}>Add draft</AddButton>
        <AddButton kind="publication">Add paper</AddButton>
      </div>
    }>
      {groups.length ? (
        <div className="grid gap-6">
          {groups.map(({ name, list }) => (
            <div key={name}>
              {(groups.length > 1 || name === "In the works") && <p className="mb-2 text-sm font-medium text-muted">{name}</p>}
              {/* Pinned papers stay on top, so they are a list of their own. */}
              <div className="grid gap-3">
                {[list.filter((paper) => paper.pinned), list.filter((paper) => !paper.pinned)].map((papers, index) => papers.length > 0 && (
                  <div key={index}>
                    <Sortable kind="publication" items={papers} name={(paper) => paper.title} className="grid gap-3" itemClassName="card p-5">
                      {(paper, handle) => <Paper paper={paper} owner={owner} handle={handle} />}
                    </Sortable>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : <Empty>Published, under review or still a draft: it all counts. Paste a DOI to fill in the details.</Empty>}
    </Section>
  );
}

export function Schools({ education }: { education: Education[] }) {
  const editable = useEditor();
  if (!education.length && !editable) return null;
  return (
    <Section id="education" title="Education" action={<AddButton kind="education">Add school</AddButton>}>
      {education.length ? (
        <Sortable kind="education" items={education} name={(entry) => entry.school} className="card divide-y divide-line" itemClassName="flex gap-4 p-5">
          {(entry, handle) => (
            <>
              {handle}
              <SiteIcon path={entry.logo_path} domain={domainOf(entry.url)} school={entry.school} fallback={schoolMark} className="size-14" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3 className="text-lg font-semibold wrap-anywhere">{entry.school}</h3>
                  <p className="text-sm text-muted tabular-nums">{formatRange(entry.start_date, entry.end_date)}</p>
                </div>
                {entry.degree && <p>{entry.degree}</p>}
                {entry.details && <Paragraphs text={entry.details} className="mt-2 max-w-prose text-[0.9375rem] text-muted" />}
              </div>
              <EditButton kind="education" item={entry} name={entry.school} />
            </>
          )}
        </Sortable>
      ) : <Empty>Add your university and its logo appears next to your degree.</Empty>}
    </Section>
  );
}

export function Activities({ activities }: { activities: Activity[] }) {
  const editable = useEditor();
  if (!activities.length && !editable) return null;
  return (
    <Section id="activities" title="Experience and activities" action={<AddButton kind="activity">Add activity</AddButton>}>
      {activities.length ? (
        <Sortable kind="activity" items={activities} name={(activity) => activity.title} className="card divide-y divide-line" itemClassName="flex gap-4 p-5">
          {(activity, handle) => (
            <>
              {handle}
              <SiteIcon path={activity.logo_path} domain={domainOf(activity.url)} school={activity.organization} fallback={initials(activity.organization || activity.title)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3 className="font-semibold wrap-anywhere">
                    {activity.url ? <a href={activity.url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline hover:underline-offset-4">{activity.title}</a> : activity.title}
                  </h3>
                  <p className="text-sm text-muted tabular-nums">{formatRange(activity.start_date, activity.end_date)}</p>
                </div>
                <p className="text-sm text-muted">{[activity.organization, label(activity.kind)].filter(Boolean).join(", ")}</p>
                {activity.description && <Paragraphs text={activity.description} className="mt-2 max-w-prose text-[0.9375rem]" />}
                {activity.tags.length > 0 && <div className="mt-3"><Tags tags={activity.tags} /></div>}
              </div>
              <EditButton kind="activity" item={activity} name={activity.title} />
            </>
          )}
        </Sortable>
      ) : <Empty>Research jobs, clubs, teaching, awards, side projects. Add the ones you&apos;d mention in an interview.</Empty>}
    </Section>
  );
}

export function Updates({ updates }: { updates: Update[] }) {
  const open = useEditor();
  if (!updates.length && !open) return null;
  return (
    <Section id="updates" title="Updates" action={updates.length > 0 && <AddButton kind="update">Post update</AddButton>}>
      {updates.length ? (
        <Sortable as="ol" kind="update" items={updates} name={(update) => `update from ${formatDate(update.posted_on)}`} className="relative grid gap-5 border-l border-line pl-6" itemClassName="flex gap-3" handleClassName="h-9 w-5 -mr-3">
          {(update, handle) => (
            <>
              <span aria-hidden className="absolute top-1.5 -left-[1.82rem] size-2.5 rounded-full bg-accent ring-4 ring-bg" />
              <div className="min-w-0 flex-1">
                <time dateTime={update.posted_on} className="text-sm text-muted">{formatDate(update.posted_on)}</time>
                <Paragraphs text={update.body} className="mt-0.5 max-w-prose" />
                {update.url && (
                  <a href={update.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline hover:underline-offset-4">
                    {domainOf(update.url)}<ArrowUpRight className="size-3.5" />
                  </a>
                )}
              </div>
              {handle}
              <EditButton kind="update" item={update} name="update" />
            </>
          )}
        </Sortable>
      ) : (
        <button type="button" onClick={() => open?.("update")} className="card w-full px-5 py-4 text-left text-muted hover:border-accent">
          What happened in your research lately?
        </button>
      )}
    </Section>
  );
}
