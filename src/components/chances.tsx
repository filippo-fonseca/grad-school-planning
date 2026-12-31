"use client";

import { ArrowRight, ArrowUpRight, Check, ChevronRight, Lock, RefreshCw, Triangle, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useSyncExternalStore, useTransition, type CSSProperties, type ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { AddButton, EditButton, EditorProvider, useEditor } from "@/components/editor";
import { OptionPill } from "@/components/dropdown";
import { Empty, Paragraphs, Section } from "@/components/section";
import { SiteIcon, schoolMark } from "@/components/site-icon";
import { accentProps } from "@/lib/accent";
import { answerSuggestionAction, saveProfileAction } from "@/lib/actions";
import {
  BASE_RATE_LABEL, breakdown, FACTORS, FACTOR_IDS, ifImproved, isActive,
  type Chances, type ProgramChances, type Session, type Step, type Suggestion,
} from "@/lib/chances";
import { PROMPTS } from "@/lib/prompts";
import type { Lab, Program } from "@/lib/schema";
import { domainOf } from "@/lib/venues";

const prompt = (id: string) => PROMPTS.find((entry) => entry.id === id)!.text;
const never = () => () => {};

/** A moment in the reader's own time zone. The server renders UTC and the browser corrects it. */
function When({ iso, time = false }: { iso: string; time?: boolean }) {
  const show = (timeZone?: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", ...(time ? { hour: "numeric", minute: "2-digit" } : {}), timeZone }).format(new Date(iso));
  return <time dateTime={iso}>{useSyncExternalStore(never, () => show(), () => show("UTC"))}</time>;
}

const Tag = ({ hue, children }: { hue?: number; children: ReactNode }) => (
  <span className="tag" style={{ [hue === undefined ? "--chroma" : "--hue"]: hue ?? 0 } as CSSProperties}>{children}</span>
);
const CONFIDENCE = { high: { hue: 150, text: "Well supported" }, medium: { hue: 85, text: "Partly supported" }, low: { hue: undefined, text: "Thin evidence" } };
const TAKING = { yes: { hue: 150, text: "Taking students" }, no: { hue: 25, text: "Not taking students" }, unknown: { hue: undefined, text: "Openings unknown" } };

export function ChancesPage({ chances, accent, editable }: { chances: Chances; accent: string; editable: boolean }) {
  const { programs, sessions, outdated, labsWithoutProgram } = chances;
  const calculated = programs.filter((entry) => entry.latest && !entry.outcome);
  const agentName = useWorkingAgent(sessions);

  return (
    <EditorProvider enabled={editable}>
      <div {...accentProps(accent)} className="mx-auto grid max-w-6xl gap-10 px-4 pt-10 pb-24 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your chances</h1>
            <p className="mt-2 max-w-prose text-pretty text-muted">Rough estimates for each program, to help you plan. They aren&apos;t predictions. Your own agent does the research, and the app does the math.</p>
          </div>
          {editable && calculated.length > 0 && <CopyButton value={prompt("calculate-my-chances")} text="Copy prompt to recalculate" />}
        </header>

        {agentName && <p role="status" className="card flex items-center gap-3 border-accent/40 px-5 py-4"><RefreshCw className="size-4 shrink-0 animate-spin text-accent" aria-hidden />{agentName} is working on this now. New results show up here as they&apos;re saved.</p>}
        {editable && !agentName && outdated.length > 0 && <OutOfDate chances={chances} />}

        {calculated.length > 0 ? <Overview programs={calculated} /> : <FirstTime hasPrograms={programs.length > 0} editable={editable} />}

        <Section id="programs" title="Programs" action={<AddButton kind="program">Add program</AddButton>}>
          {labsWithoutProgram.length > 0 && editable && <LooseLabs labs={labsWithoutProgram} />}
          {programs.length ? <ul className="grid gap-4">{programs.map((entry) => <ProgramCard key={entry.program.id} entry={entry} />)}</ul>
            : <Empty>Programs show up here when you add a target lab with its university and program. You can also add one yourself.</Empty>}
        </Section>

        <div className="grid items-start gap-4 lg:grid-cols-2">
          <section className="card p-5"><AutoUpdate on={chances.autoUpdate} disabled={!editable} /></section>
          <PrivateNotes notes={chances.applicantNotes} />
        </div>

        <Section id="log" title="Calculation log">
          {sessions.length ? <ol className="grid gap-3">{sessions.map((session, index) => <SessionEntry key={session.id} session={session} startOpen={index === 0} />)}</ol>
            : <Empty>Each time an agent works on your chances, you&apos;ll see here what it looked up, what it asked you and what it decided.</Empty>}
        </Section>

        <Method />
      </div>
    </EditorProvider>
  );
}

/** The name of the agent with an open session. The page refreshes while it works. */
function useWorkingAgent(sessions: Session[]) {
  const router = useRouter();
  const working = sessions.find((session) => session.status === "running");
  const active = useSyncExternalStore(never, () => Boolean(working && isActive(working, Date.now())), () => false);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [active, router]);
  return active ? working!.agent || "Your agent" : null;
}

function FirstTime({ hasPrograms, editable }: { hasPrograms: boolean; editable: boolean }) {
  if (!editable) return null;
  const steps = [
    <><Link href="/settings#agent" className="text-accent underline underline-offset-4">Connect your agent</Link>, if you haven&apos;t yet.</>,
    hasPrograms ? <>Check that the programs below are the ones you&apos;re applying to.</> : <>Add the programs you&apos;re applying to, or target labs with a university and program.</>,
    <>Paste the prompt into your agent. It asks what it needs to know, researches each program and fills in this page.</>,
  ];
  return (
    <section className="card grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
      <ol className="grid gap-3">{steps.map((step, index) => <li key={index} className="flex gap-3"><span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-accent/12 text-sm font-semibold text-accent">{index + 1}</span><span className="pt-0.5">{step}</span></li>)}</ol>
      <CopyButton value={prompt("calculate-my-chances")} text="Copy the prompt" className="btn-primary" />
    </section>
  );
}

function OutOfDate({ chances: { outdated, autoUpdate } }: { chances: Chances }) {
  return (
    <section className="card flex flex-wrap items-center justify-between gap-4 border-warn/40 p-5">
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="font-semibold">{outdated.length === 1 ? "One program is" : `${outdated.length} programs are`} out of date</h2>
        <p className="text-pretty text-muted">{autoUpdate ? "Your agent will catch up the next time it works with Gradfolio. To do it now, paste this prompt." : "Automatic updates are off, so nothing happens until you ask your agent."}</p>
      </div>
      <CopyButton value={prompt("update-my-chances")} text="Copy prompt to update" />
    </section>
  );
}

function LooseLabs({ labs }: { labs: Lab[] }) {
  return (
    <div className="mb-4 rounded-2xl border border-dashed border-line px-5 py-4">
      <p className="text-pretty text-muted">These labs need a university and a program before they count toward your chances.</p>
      <ul className="mt-1">{labs.map((lab) => <li key={lab.id} className="flex items-center gap-1 font-medium">{lab.lab_name}<EditButton kind="lab" item={lab} name={lab.lab_name} /></li>)}</ul>
    </div>
  );
}

// Overview --------------------------------------------------------------------

/** One row per program: a bar for the range, a dot for the estimate, a tick for the program's usual rate. */
function Overview({ programs }: { programs: ProgramChances[] }) {
  const top = programs.some((entry) => entry.latest!.high > 50) ? 100 : 50;
  const ticks = top === 100 ? [0, 25, 50, 75, 100] : [0, 10, 20, 30, 40, 50];
  const at = (percent: number) => `${(Math.min(percent, top) / top) * 100}%`;
  return (
    <section aria-labelledby="overview-title" className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="overview-title" className="text-xl font-semibold tracking-tight">At a glance</h2>
        <ul aria-label="Key" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-full bg-accent" />Estimate</li>
          <li className="flex items-center gap-2"><span aria-hidden className="h-2 w-6 rounded-full bg-accent/25" />Likely range</li>
          <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-0.5 bg-ink" />Program&apos;s admission rate</li>
        </ul>
      </div>
      <ul className="mt-4">
        {programs.map(({ program, labs, latest }) => {
          const { low, likely, high, worksheet } = latest!;
          return (
            <li key={program.id}>
              <a href={`#program-${program.id}`} title={`About ${likely}%, between ${low}% and ${high}%. The program admits ${worksheet.base_rate.percent}%.`}
                className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 rounded-xl py-3 hover:bg-sunken sm:-mx-3 sm:grid-cols-[19rem_1fr_5.5rem] sm:px-3">
                <span className="flex min-w-0 items-center gap-3">
                  <SiteIcon domain={domainOf(program.url)} school={program.university} fallback={schoolMark} className="size-9" />
                  <span className="min-w-0"><span className="block truncate font-medium">{program.name}</span><span className="block truncate text-sm text-muted">{program.university}{labs.length > 1 && `, ${labs.length} labs`}</span></span>
                </span>
                <span aria-hidden className="relative h-6 max-sm:col-span-2 max-sm:row-start-2">
                  <span className="absolute inset-x-0 top-1/2 border-t border-line" />
                  <span className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-accent/25" style={{ left: at(low), right: `calc(100% - ${at(high)})` }} />
                  <span className="absolute top-1 h-4 w-0.5 -translate-x-1/2 bg-ink" style={{ left: at(worksheet.base_rate.percent) }} />
                  <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: at(likely) }} />
                </span>
                <span className="text-right leading-tight"><span className="block font-display text-xl font-semibold tabular-nums">{likely}%</span><span className="block text-sm whitespace-nowrap text-muted tabular-nums">{low} to {high}%</span></span>
              </a>
            </li>
          );
        })}
      </ul>
      <div aria-hidden className="grid gap-x-5 text-xs text-muted sm:grid-cols-[19rem_1fr_5.5rem]">
        <span className="relative h-4 sm:col-start-2">{ticks.map((tick) => <span key={tick} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums first:translate-x-0 last:-translate-x-full" style={{ left: at(tick) }}>{tick}%</span>)}</span>
      </div>
    </section>
  );
}

// One program -----------------------------------------------------------------

function ProgramCard({ entry }: { entry: ProgramChances }) {
  const { program, labs, latest, outcome, changes, history, suggestions } = entry;
  const open = suggestions.filter((suggestion) => suggestion.status === "open");
  return (
    <li id={`program-${program.id}`} className="card scroll-mt-20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <SiteIcon domain={domainOf(program.url)} school={program.university} fallback={schoolMark} className="size-12" />
        <div className="min-w-48 flex-1">
          <h3 className="text-lg leading-snug font-semibold">{program.url ? <a href={program.url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline hover:underline-offset-4">{program.name}</a> : program.name}</h3>
          <p className="text-muted">{program.university}</p>
          {!latest && <p className="mt-1 text-sm text-muted">{labs.length ? labs.map((lab) => lab.pi_name || lab.lab_name).join(", ") : "No labs here yet"}</p>}
        </div>
        {outcome ? <Tag hue={outcome === "admitted" ? 150 : 25}>{outcome === "admitted" ? "Admitted" : "Declined"}</Tag>
          : latest ? (
            <div className="sm:text-right">
              <p className="font-display text-4xl leading-none font-semibold tabular-nums">{latest.likely}%</p>
              <p className="mt-1.5 text-sm text-muted tabular-nums">between {latest.low} and {latest.high}%</p>
            </div>
          ) : <Tag>Not calculated yet</Tag>}
        <EditButton kind="program" item={program} name={`${program.name} at ${program.university}`} />
      </div>
      <Funding program={program} />
      {program.notes && <Paragraphs text={program.notes} className="mt-3 max-w-prose text-sm text-muted" />}

      {latest && !outcome && (
        <>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <Tag hue={CONFIDENCE[latest.confidence].hue}>{CONFIDENCE[latest.confidence].text}</Tag>
            <span>Calculated <When iso={latest.created_at} /></span>
            {history.length > 1 && <History history={history} />}
          </p>
          {changes.length > 0 && (
            <div className="mt-4 rounded-xl bg-warn/10 px-4 py-3 text-[0.9375rem]">
              <p className="font-medium">Changed since this was calculated</p>
              <ul className="mt-1 list-disc pl-5">{changes.slice(0, 6).map((change) => <li key={change}>{change}</li>)}{changes.length > 6 && <li>and {changes.length - 6} more</li>}</ul>
            </div>
          )}
          <Paragraphs text={latest.worksheet.summary} className="mt-4 max-w-prose" />
        </>
      )}

      {open.length > 0 && !outcome && (
        <div className="mt-5">
          <h4 className="font-semibold">You may also like {open.length === 1 ? "this PI" : "these PIs"}</h4>
          <ul className="mt-2 grid gap-3 lg:grid-cols-2">{open.map((suggestion) => <SuggestionCard key={suggestion.id} suggestion={suggestion} />)}</ul>
        </div>
      )}

      {latest && !outcome && (
        <div className="mt-6 grid gap-x-10 gap-y-7 border-t border-line pt-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <AddsUp entry={entry} />
          <div className="grid content-start gap-7">
            <Advisors entry={entry} />
            <NextSteps entry={entry} />
          </div>
          <Sources entry={entry} />
        </div>
      )}
    </li>
  );
}

/** Who pays. Hidden until someone has looked it up, except for the owner, who sees that it's missing. */
function Funding({ program }: { program: Program }) {
  const editable = Boolean(useEditor());
  const { funding, funding_details: details, funding_url: url } = program;
  if (funding === "unknown" && !details && !editable) return null;
  return (
    <div className="mt-4 max-w-prose text-[0.9375rem]">
      <OptionPill value={funding} />
      <p className="mt-1.5 text-pretty whitespace-pre-line">
        {details || (funding === "unknown" ? <span className="text-muted">Your agent looks this up when it works out your chances. You can also add it yourself with the edit button.</span> : null)}
        {url && <> <Outside href={url}>Funding page</Outside></>}
      </p>
    </div>
  );
}

function History({ history }: { history: ProgramChances["history"] }) {
  const past = history.slice(0, 5).reverse();
  return (
    <span className="flex flex-wrap items-center gap-1.5 tabular-nums" aria-label="Earlier estimates">
      {past.map((point, index) => (
        <span key={point.created_at} className="flex items-center gap-1.5">
          {index > 0 && <ArrowRight className="size-3" aria-label="then" />}
          <span title={`Between ${point.low}% and ${point.high}%`} className={index === past.length - 1 ? "font-semibold text-ink" : ""}>{point.likely}%</span>
        </span>
      ))}
    </span>
  );
}

const points = (value: number) => {
  const size = Math.abs(value);
  return `${value > 0 ? "+" : "−"}${size < 1 ? size.toFixed(1) : Math.round(size)}`;
};

// Phones get the bar on its own line under the name.
const BAR = "relative h-4 max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2 max-sm:h-2.5";

/** The path from the program's admission rate to the estimate, one factor at a time. */
function AddsUp({ entry }: { entry: ProgramChances }) {
  const { worksheet, likely } = entry.latest!;
  const { base_rate: base } = worksheet;
  const steps = breakdown(worksheet);
  const top = Math.max(base.percent, ...steps.map((step) => step.after), 1) * 1.05;
  const at = (percent: number) => `${(percent / top) * 100}%`;
  const row = "grid grid-cols-[1rem_1fr_auto] items-center gap-x-3 gap-y-1.5 py-2 text-[0.9375rem] sm:grid-cols-[1rem_9rem_1fr_4.5rem]";
  return (
    <div>
      <h4 className="font-semibold">How it adds up</h4>
      <p className="text-sm text-muted">Open a row to see the evidence.</p>
      <ul className="mt-2 divide-y divide-line">
        <Row className={row} name="Admission rate" value={`${base.percent}%`} detail={<>{base.note} <span className="text-muted">Figure {BASE_RATE_LABEL[base.kind]}{base.year && `, ${base.year}`}.</span>{base.url && <> <Outside href={base.url}>Source</Outside></>}</>}>
          <span className="absolute inset-y-0 left-0 rounded-r bg-muted/50" style={{ width: at(base.percent) }} />
        </Row>
        {steps.map(({ id, known, evidence, before, after }) => {
          const change = after - before;
          return (
            <Row key={id} className={row} name={FACTORS[id].name} detail={evidence}
              value={!known ? "Unknown" : Math.abs(change) < 0.05 ? "Typical" : `${points(change)} pts`} quiet={!known || Math.abs(change) < 0.05}>
              <span className="absolute -inset-y-1 border-l border-dashed border-muted/60" style={{ left: at(before) }} />
              {Math.abs(change) >= 0.05 && <span className={`absolute inset-y-0 min-w-0.5 rounded-sm ${change > 0 ? "bg-accent" : "bg-warn"}`} style={{ left: at(Math.min(before, after)), width: at(Math.abs(change)) }} />}
            </Row>
          );
        })}
      </ul>
      <p className={`${row} border-t border-ink/30 font-semibold`}><span /><span>Estimate</span><span aria-hidden className={BAR}><span className="absolute inset-y-0 left-0 rounded-r bg-accent" style={{ width: at(Math.min(likely, top)) }} /></span><span className="text-right tabular-nums">{likely}%</span></p>
    </div>
  );
}

function Row({ name, value, quiet = false, detail, className, children }: { name: string; value: string; quiet?: boolean; detail: ReactNode; className: string; children: ReactNode }) {
  return (
    <li>
      <details className="group">
        <summary className={`${className} list-none hover:text-accent [&::-webkit-details-marker]:hidden`}>
          <ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" aria-hidden />
          <span>{name}</span>
          <span aria-hidden className={BAR}>{children}</span>
          <span className={`text-right text-sm tabular-nums ${quiet ? "text-muted" : "font-medium"}`}>{value}</span>
        </summary>
        <p className="pb-3 pl-7 text-[0.9375rem] text-pretty">{detail}</p>
      </details>
    </li>
  );
}

const Outside = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-4">{children}<ArrowUpRight className="ml-0.5 inline size-3.5" aria-hidden /></a>
);

function Advisors({ entry: { labs, latest } }: { entry: ProgramChances }) {
  if (!labs.length) return null;
  return (
    <div>
      <h4 className="font-semibold">PIs on your list</h4>
      <ul className="mt-2 grid gap-4">
        {labs.map((lab) => {
          const found = latest!.worksheet.advisors.find((advisor) => advisor.lab_id === lab.id);
          return (
            <li key={lab.id}>
              <p className="font-medium">{lab.pi_name || lab.lab_name}</p>
              {found ? (
                <>
                  <p className="mt-1 flex flex-wrap gap-1.5">
                    <Tag hue={{ strong: 150, good: 185, weak: 50 }[found.fit]}>{{ strong: "Strong fit", good: "Good fit", weak: "Weak fit" }[found.fit]}</Tag>
                    <Tag hue={TAKING[found.taking_students].hue}>{TAKING[found.taking_students].text}</Tag>
                    {found.knows_user && <Tag hue={300}>Knows you</Tag>}
                  </p>
                  <p className="mt-1 text-[0.9375rem] text-pretty">{found.note}</p>
                </>
              ) : <p className="text-sm text-muted">Added after this was calculated.</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NextSteps({ entry: { latest } }: { entry: ProgramChances }) {
  const { worksheet, likely } = latest!;
  return (
    <div>
      <h4 className="font-semibold">What would help</h4>
      <ul className="mt-2 grid gap-3">
        {worksheet.next_steps.map(({ action, factor }) => {
          const better = ifImproved(worksheet, factor);
          return (
            <li key={action} className="flex gap-3 text-[0.9375rem]">
              <Triangle className="mt-1.5 size-3 shrink-0 fill-accent text-accent" aria-hidden />
              <span>{action}{better !== null && better > likely && <span className="block text-sm text-muted">If it lifts {FACTORS[factor].name[0].toLowerCase() + FACTORS[factor].name.slice(1)} one level: about {better}%</span>}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Sources({ entry: { latest } }: { entry: ProgramChances }) {
  const { other_pis, sources } = latest!.worksheet;
  return (
    <details className="text-[0.9375rem] lg:col-span-2">
      <summary className="w-fit text-sm font-medium text-muted hover:text-ink">Other PIs checked, and {sources.length} {sources.length === 1 ? "source" : "sources"}</summary>
      <Paragraphs text={other_pis} className="mt-2 max-w-prose" />
      <ul className="mt-3 grid gap-1">{sources.map((source) => <li key={source.url}><Outside href={source.url}>{source.title}</Outside></li>)}</ul>
    </details>
  );
}

function SuggestionCard({ suggestion }: { suggestion: Suggestion }) {
  const editable = Boolean(useEditor());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const answer = (decision: "added" | "dismissed") => start(async () => {
    const result = await answerSuggestionAction(suggestion.id, decision).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
    setError(result.ok ? "" : result.error);
  });
  return (
    <li className="flex flex-col rounded-xl bg-sunken p-4">
      <p className="font-semibold">{suggestion.pi_name}</p>
      <p className="text-sm"><Outside href={suggestion.url}>{suggestion.lab_name}</Outside></p>
      <p className="mt-2"><Tag hue={TAKING[suggestion.taking_students].hue}>{TAKING[suggestion.taking_students].text}</Tag></p>
      <Paragraphs text={suggestion.reason} className="mt-2 text-[0.9375rem]" />
      {editable && (
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => answer("added")}><Check className="size-4" />Add to my labs</button>
          <button type="button" className="btn" disabled={pending} onClick={() => answer("dismissed")}><X className="size-4" />Not for me</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </li>
  );
}

// Settings and log ------------------------------------------------------------

export function AutoUpdate({ on, disabled = false }: { on: boolean; disabled?: boolean }) {
  const [shown, show] = useOptimistic(on);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  return (
    <div>
      <label className="flex items-start justify-between gap-5">
        <span>
          <span className="font-semibold">Keep my chances up to date</span>
          <span className="mt-1 block text-[0.9375rem] text-pretty text-muted">When something important changes, such as a paper, a recommender or a PI you&apos;ve met, your agent updates your chances the next time it works with Gradfolio.</span>
        </span>
        <input type="checkbox" role="switch" checked={shown} disabled={disabled} className="switch mt-0.5"
          onChange={(event) => {
            const next = event.target.checked;
            start(async () => {
              show(next);
              const result = await saveProfileAction({ chances_auto_update: next }).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
              setError(result.ok ? "" : result.error);
            });
          }} />
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function PrivateNotes({ notes }: { notes: string }) {
  const editable = Boolean(useEditor());
  const [draft, setDraft] = useState(notes);
  const [saved, setSaved] = useState(notes);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // Picks up notes an agent saved while the page was open, unless the user is typing.
  if (notes !== saved) {
    setSaved(notes);
    if (draft === saved) setDraft(notes);
  }
  if (!editable) return null;
  return (
    <form className="card grid gap-2 p-5" onSubmit={(event) => {
      event.preventDefault();
      start(async () => {
        const result = await saveProfileAction({ applicant_notes: draft }).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
        setError(result.ok ? "" : result.error);
      });
    }}>
      <label htmlFor="applicant-notes" className="flex items-center gap-1.5 font-semibold"><Lock className="size-4 text-muted" aria-hidden />Private notes for your agent</label>
      <textarea id="applicant-notes" className="field" rows={3} maxLength={5000} value={draft} onChange={(event) => setDraft(event.target.value)} aria-describedby="applicant-notes-hint"
        placeholder="Applying for the NSF fellowship. I need to stay on the East Coast." />
      <div className="flex items-start justify-between gap-4">
        <p id="applicant-notes-hint" className="text-sm text-pretty text-muted">Anything that matters but isn&apos;t on your page: test scores, fellowships, limits on where you can go.</p>
        <button className="btn" disabled={pending || draft.trim() === notes}>{pending ? "Saving" : "Save"}</button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}

const TRIGGER: Record<Session["trigger"], string> = { requested: "You asked", profile_changed: "Automatic update", plan_changed: "Your list changed" };
const KIND: Record<Step["kind"], string> = { research: "Looked up", question: "Asked you", answer: "You said", decision: "You decided", change: "Changed", result: "Result", note: "Note" };

function SessionEntry({ session, startOpen }: { session: Chances["sessions"][number]; startOpen: boolean }) {
  const active = useSyncExternalStore(never, () => isActive(session, Date.now()), () => session.status === "running");
  const state = session.status === "finished" ? null : active ? <Tag hue={250}>Working</Tag> : <Tag>Didn&apos;t finish</Tag>;
  return (
    <li className="card">
      <details open={startOpen} className="group">
        <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" aria-hidden />
          <span className="font-semibold"><When iso={session.created_at} time /></span>
          <span className="text-muted">{TRIGGER[session.trigger]}{session.agent && `, by ${session.agent}`}</span>
          {state}
          <span className="ml-auto text-sm text-muted">{session.program_ids.length} {session.program_ids.length === 1 ? "program" : "programs"}</span>
        </summary>
        <div className="border-t border-line px-5 py-4">
          <p className="max-w-prose text-muted">{session.reason}</p>
          {session.steps.length > 0 && (
            <ol className="mt-3 grid gap-2.5 text-[0.9375rem]">
              {session.steps.map((step) => (
                <li key={step.id} className="grid gap-x-4 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                  <span className={`text-sm font-medium sm:pt-px ${step.kind === "result" ? "text-accent" : "text-muted"}`}>{KIND[step.kind]}</span>
                  <span className={`max-w-prose ${step.kind === "result" ? "font-medium" : ""}`}>{step.body}</span>
                </li>
              ))}
            </ol>
          )}
          {session.summary && <Paragraphs text={session.summary} className="mt-4 max-w-prose rounded-xl bg-sunken px-4 py-3" />}
        </div>
      </details>
    </li>
  );
}

function Method() {
  return (
    <details className="text-[0.9375rem]">
      <summary className="w-fit font-medium text-muted hover:text-ink">How the math works</summary>
      <div className="mt-3 grid max-w-prose gap-3 text-pretty">
        <p>Think of a race with a staggered start. The program&apos;s admission rate is where a typical applicant stands. Each factor then moves you forward or back from there, depending on how you compare with the people who usually apply.</p>
        <p>Your agent rates seven factors from −2 to +2, and has to back each one with evidence. The app turns the admission rate into odds and multiplies them once per point of rating. The same ratings always give the same number, whichever agent you use.</p>
        <ul className="grid gap-1 sm:grid-cols-2">{FACTOR_IDS.map((id) => <li key={id} className="flex justify-between gap-4 rounded-lg bg-sunken px-3 py-1.5"><span>{FACTORS[id].name}</span><span className="text-muted tabular-nums">×{FACTORS[id].weight} per point</span></li>)}</ul>
        <p>Something your agent couldn&apos;t find out doesn&apos;t move the estimate. It makes the range wider.</p>
        <p className="text-muted">The weights are a judgment about what committees care about. They aren&apos;t fitted to real admissions results, so compare programs with each other and watch what moves, rather than trusting any single number.</p>
      </div>
    </details>
  );
}
