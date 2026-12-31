"use client";

import { ArrowUpRight, CalendarPlus, Gauge, Lock, Mail, X } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { OptionPill } from "@/components/dropdown";
import { Avatar } from "@/components/avatar";
import { AddButton, EditButton, useEditor } from "@/components/editor";
import { Empty, Paragraphs, Section, Tags } from "@/components/section";
import { Sortable } from "@/components/sortable";
import { SiteIcon, initials, schoolMark } from "@/components/site-icon";
import { StatusSelect } from "@/components/status-select";
import { addStarterTasksAction, deleteItemAction, saveItemAction } from "@/lib/actions";
import { clusterByDate, countdown, daysBetween, formatDate, isSettled, urgency, type Urgency } from "@/lib/dates";
import { LAB_STATUS, RECOMMENDER_STATUS, type Lab, type LabTask, type Program, type Recommender } from "@/lib/schema";
import { domainOf } from "@/lib/venues";

const utcToday = () => new Date().toISOString().slice(0, 10);
const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const subscribe = (changed: () => void) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};
/** Today where the reader is. The server renders with UTC and the browser corrects it. */
const useToday = () => useSyncExternalStore(subscribe, localToday, utcToday);

const TONE: Record<Urgency, string> = { past: "text-muted", urgent: "text-danger", soon: "text-warn", calm: "text-ink" };
const DOT: Record<Urgency, string> = { past: "bg-muted", urgent: "bg-danger", soon: "bg-warn", calm: "bg-accent" };

type DatedLab = Lab & { deadline: string };

function Timeline({ labs, today }: { labs: DatedLab[]; today: string }) {
  const last = labs.map((lab) => lab.deadline).sort().at(-1)!;
  const span = Math.max(30, Math.ceil(daysBetween(today, last) * 1.06));
  const clusters = clusterByDate(labs, today, span, 0.15);

  const months: { position: number; name: string }[] = [];
  const cursor = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  for (;;) {
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    const date = cursor.toISOString().slice(0, 10);
    const position = daysBetween(today, date) / span;
    if (position > 1) break;
    months.push({ position, name: formatDate(date, { month: "short" }) });
  }
  const every = Math.ceil(months.length / 10);

  return (
    <div className="card overflow-hidden p-5">
      <h3 className="font-semibold">Deadline runway</h3>
      {/* Phones get the same groups as a plain list. */}
      <ol className="mt-3 grid gap-3 sm:hidden">
        {clusters.map((cluster) => <li key={cluster.items[0].id}><ClusterLabel labs={cluster.items} today={today} /></li>)}
      </ol>
      <div className="relative mt-4 mr-36 hidden pb-7 sm:block">
        <ol className="flex min-h-24 items-end">
          {clusters.map((cluster) => {
            const tone = urgency(daysBetween(today, cluster.items[0].deadline));
            return (
              <li key={cluster.items[0].id} className="absolute bottom-7" style={{ left: `${cluster.position * 100}%` }}>
                <div className="border-l border-line pb-4 pl-2.5"><ClusterLabel labs={cluster.items} today={today} /></div>
                <span aria-hidden className={`absolute -bottom-1.5 -left-1.5 size-3 rounded-full ring-3 ring-surface ${DOT[tone]}`} />
              </li>
            );
          })}
        </ol>
        <div aria-hidden className="absolute inset-x-0 bottom-7 -mr-36 border-t-2 border-line" />
        <div aria-hidden className="text-xs text-muted">
          <span className="absolute bottom-0 left-0">Today</span>
          {months.map(({ position, name }, index) => index % every === 0 && position > 0.07 && (
            <span key={position} className="absolute bottom-0 -translate-x-1/2" style={{ left: `${position * 100}%` }}>{name}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ClusterLabel({ labs, today }: { labs: DatedLab[]; today: string }) {
  const days = daysBetween(today, labs[0].deadline);
  const lastDeadline = labs.at(-1)!.deadline;
  const short = { month: "short", day: "numeric" } as const;
  return (
    <div className="w-32 text-sm leading-snug">
      <div className="mb-1.5 flex -space-x-2">
        {labs.slice(0, 4).map((lab) => <SiteIcon key={lab.id} path={lab.logo_path} domain={domainOf(lab.url)} school={lab.university} fallback={lab.university ? schoolMark : initials(lab.lab_name).slice(0, 2)} className="size-8 ring-2 ring-surface" />)}
      </div>
      <p className="truncate font-medium" title={labs.map((lab) => lab.lab_name).join(", ")}>{labs.length === 1 ? labs[0].lab_name : `${labs.length} labs`}</p>
      <p className="text-muted">{formatDate(labs[0].deadline, short)}{lastDeadline !== labs[0].deadline && ` to ${formatDate(lastDeadline, short)}`}</p>
      <p className={TONE[urgency(days)]}>{countdown(days)}</p>
    </div>
  );
}

function Tasks({ lab }: { lab: Lab }) {
  const editable = Boolean(useEditor());
  const [tasks, change] = useOptimistic(lab.tasks, (current, patch: { id: string; done?: boolean; removed?: boolean }) =>
    patch.removed ? current.filter((task) => task.id !== patch.id) : current.map((task) => (task.id === patch.id ? { ...task, done: patch.done! } : task)));
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState("");

  const run = (work: () => Promise<{ ok: true } | { ok: false; error: string }>, optimistic?: Parameters<typeof change>[0], done?: () => void) =>
    start(async () => {
      if (optimistic) change(optimistic);
      const result = await work().catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
      setError(result.ok ? "" : result.error);
      if (result.ok) done?.();
    });

  if (!tasks.length && !editable) return null;
  const doneCount = tasks.filter((task) => task.done).length;

  return (
    <div className="mt-4 border-t border-line pt-4">
      {tasks.length > 0 && (
        <>
          <div className="mb-2 flex items-center gap-3">
            <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(doneCount / tasks.length) * 100}%` }} /></div>
            <p className="shrink-0 text-sm text-muted tabular-nums">{doneCount} of {tasks.length} done</p>
          </div>
          <Sortable kind="lab_task" items={tasks} name={(task: LabTask) => task.title} itemClassName="group flex items-center gap-2.5" handleClassName="absolute top-0.5 -left-5 h-7 w-5">
            {(task, handle) => (
              <>
                {handle}
                <label className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-[0.9375rem]">
                  <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={task.done} disabled={!editable}
                    onChange={(event) => { const done = event.target.checked; run(() => saveItemAction("lab_task", task.id, { done }), { id: task.id, done }); }} />
                  <span className={`wrap-anywhere ${task.done ? "text-muted line-through" : ""}`}>{task.title}</span>
                  {task.due_date && !task.done && <span className="ml-auto shrink-0 text-sm text-muted">{formatDate(task.due_date, { month: "short", day: "numeric" })}</span>}
                </label>
                {editable && (
                  <button type="button" aria-label={`Remove ${task.title}`} className="grid size-7 place-items-center rounded text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                    onClick={() => run(() => deleteItemAction("lab_task", task.id), { id: task.id, removed: true })}><X className="size-3.5" /></button>
                )}
              </>
            )}
          </Sortable>
        </>
      )}
      {editable && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <form className="min-w-40 flex-1" onSubmit={(event) => { event.preventDefault(); if (draft.trim()) run(() => saveItemAction("lab_task", null, { lab_id: lab.id, title: draft }), undefined, () => setDraft("")); }}>
            <input aria-label={`Add a task for ${lab.lab_name}`} className="field" placeholder="Add a task, then press Enter" value={draft} disabled={pending && Boolean(draft)} maxLength={300} onChange={(event) => setDraft(event.target.value)} />
          </form>
          {!tasks.length && <button type="button" className="btn" disabled={pending} onClick={() => run(() => addStarterTasksAction(lab.id))}>Use the usual checklist</button>}
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function LabCard({ lab, program, today, handle }: { lab: Lab; program?: Program; today: string; handle: ReactNode }) {
  const days = lab.deadline ? daysBetween(today, lab.deadline) : null;
  const settled = isSettled(lab.status);
  return (
    <>
      {handle}
      <div className="flex gap-4">
        <SiteIcon path={lab.logo_path} domain={domainOf(lab.url)} school={lab.university} fallback={lab.university ? schoolMark : initials(lab.lab_name)} className="size-12" />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-snug font-semibold wrap-anywhere">
            {lab.url ? <a href={lab.url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline hover:underline-offset-4">{lab.lab_name}</a> : lab.lab_name}
          </h3>
          {lab.pi_name && (
            <p className="flex items-center gap-1.5 text-[0.9375rem]">
              <span>{lab.pi_name}</span>
              {lab.pi_email && <a href={`mailto:${lab.pi_email}`} aria-label={`Email ${lab.pi_name}`} title={lab.pi_email} className="p-1 text-muted hover:text-accent"><Mail className="size-4" /></a>}
            </p>
          )}
          {lab.university && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              {(lab.url || lab.logo_path) && <SiteIcon school={lab.university} fallback={schoolMark} className="size-5" />}
              <span className="truncate" title={lab.university}>{lab.university}</span>
            </p>
          )}
          {lab.program && <p className="mt-0.5 line-clamp-2 text-sm text-muted" title={lab.program}>{lab.program}</p>}
          {program && program.funding !== "unknown" && <p className="mt-2" title={program.funding_details || undefined}><OptionPill value={program.funding} /></p>}
        </div>
        <EditButton kind="lab" item={lab} name={lab.lab_name} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusSelect kind="lab" id={lab.id} name={lab.lab_name} status={lab.status} options={LAB_STATUS} />
        <OptionPill value={lab.priority} />
        {lab.deadline && days !== null && (
          <p className="ml-auto text-right text-sm">
            <time dateTime={lab.deadline} className="font-medium">{formatDate(lab.deadline)}</time>
            {!settled && <span className={`ml-2 ${TONE[urgency(days)]}`}>{countdown(days)}</span>}
          </p>
        )}
      </div>

      {lab.summary && <Paragraphs text={lab.summary} className="mt-4 text-[0.9375rem]" />}
      {lab.tags.length > 0 && <div className="mt-3"><Tags tags={lab.tags} /></div>}
      {lab.pi_connection && !/^none\.?$/i.test(lab.pi_connection) && <p className="mt-4 text-[0.9375rem]"><span className="font-medium">How you know the PI:</span> {lab.pi_connection}</p>}
      {(lab.why_fit || lab.notes) && (
        <details className="mt-4 text-[0.9375rem]">
          <summary className="w-fit text-sm font-medium text-muted hover:text-ink">{lab.why_fit && lab.notes ? "Why it fits, and notes" : lab.why_fit ? "Why it fits" : "Notes"}</summary>
          {lab.why_fit && <Paragraphs text={lab.why_fit} className="mt-2" />}
          {lab.notes && <Paragraphs text={lab.notes} className={`mt-3 ${lab.why_fit ? "border-t border-line pt-3" : ""}`} />}
        </details>
      )}
      <Tasks lab={lab} />
      {lab.application_url && (
        <a className="btn mt-4 w-fit" href={lab.application_url} target="_blank" rel="noreferrer">Open application<ArrowUpRight className="size-4" /></a>
      )}
    </>
  );
}

const FILTERS = { all: "All", open: "To do", settled: "Sent or decided" } as const;

export function Planning({ labs, programs, recommenders }: { labs: Lab[]; programs: Program[]; recommenders: Recommender[] }) {
  const editable = Boolean(useEditor());
  const today = useToday();
  const [filter, setFilter] = useState<keyof typeof FILTERS>("all");
  const upcoming = labs.filter((lab): lab is DatedLab => lab.deadline !== null && lab.deadline >= today && !isSettled(lab.status));
  const shown = labs.filter((lab) => filter === "all" || isSettled(lab.status) === (filter === "settled"));

  return (
    <div className="mt-16 border-t border-line pt-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="planning" className="text-3xl font-semibold tracking-tight">Planning</h2>
          <p className="mt-1 flex items-center gap-1.5 text-muted"><Lock className="size-4" aria-hidden />Your workspace. It never shows in the preview of your page.</p>
        </div>
        <Link className="btn" href={editable ? "/chances" : "/demo/chances"}><Gauge className="size-4" />See your chances</Link>
      </div>

      <div className="grid gap-10">
        {upcoming.length > 0 && <Timeline labs={upcoming} today={today} />}

        <Section id="labs" title="Target labs" action={
          <div className="flex gap-2">
            {editable && labs.some((lab) => lab.deadline) && <a className="btn" href="/api/deadlines.ics"><CalendarPlus className="size-4" /><span className="max-sm:sr-only">Add deadlines to calendar</span></a>}
            <AddButton kind="lab">Add lab</AddButton>
          </div>
        }>
          {labs.some((lab) => isSettled(lab.status)) && (
            <div role="group" aria-label="Filter labs" className="mb-3 flex gap-2">
              {Object.entries(FILTERS).map(([key, name]) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key as keyof typeof FILTERS)} className={`pill min-h-8 px-3 ${filter === key ? "pill-accent" : ""}`}>{name}</button>
              ))}
            </div>
          )}
          {shown.length ? (
            <Sortable kind="lab" items={shown} name={(lab) => lab.lab_name} className="grid items-start gap-4 lg:grid-cols-2" itemClassName="card flex flex-col p-5">
              {(lab, handle) => <LabCard lab={lab} program={programs.find((program) => program.id === lab.program_id)} today={today} handle={handle} />}
            </Sortable>
          )
            : labs.length ? <Empty>No labs here yet.</Empty>
            : <Empty>Add the first lab you&apos;d love to join: who runs it, what they do and when applications close.</Empty>}
        </Section>

        {(recommenders.length > 0 || editable) && (
          <Section id="letters" title="Recommendation letters" action={<AddButton kind="recommender">Add recommender</AddButton>}>
            {recommenders.length ? (
              <Sortable kind="recommender" items={recommenders} name={(person) => person.name} className="card divide-y divide-line" itemClassName="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                {(person, handle) => (
                  <>
                    {handle}
                    <Avatar name={person.name} path={person.photo_path} url={person.photo_url} />
                    <div className="min-w-40 flex-1">
                      <h3 className="font-semibold">{person.name}</h3>
                      <p className="text-sm text-muted">{person.role}</p>
                      {person.relationship && <p className="mt-1 max-w-prose text-[0.9375rem]">{person.relationship}</p>}
                    </div>
                    <StatusSelect kind="recommender" id={person.id} name={person.name} status={person.status} options={RECOMMENDER_STATUS} />
                    {person.email && <a href={`mailto:${person.email}`} aria-label={`Email ${person.name}`} title={person.email} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-sunken"><Mail className="size-4" /></a>}
                    <EditButton kind="recommender" item={person} name={person.name} />
                  </>
                )}
              </Sortable>
            ) : <Empty>Most programs want three letters. Track who you&apos;ll ask, and who has said yes.</Empty>}
          </Section>
        )}
      </div>
    </div>
  );
}
