"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { label as title } from "@/lib/schema";

export type Choice = { value: string; content: ReactNode };

const GAP = 6;

// React's autoFocus only calls focus(), and popovers look for the attribute.
const autofocus = (input: HTMLInputElement | null) => input?.setAttribute("autofocus", "");

/** Fits the list under its button, or above it when there's more room there. */
function place(button: HTMLElement, panel: HTMLElement) {
  const rect = button.getBoundingClientRect();
  const view = window.visualViewport;
  const top = view?.offsetTop ?? 0;
  const bottom = top + (view?.height ?? window.innerHeight);
  const width = Math.min(Math.max(rect.width, 256), window.innerWidth - 16);
  const below = bottom - rect.bottom - GAP - 8;
  const above = rect.top - top - GAP - 8;
  const up = below < 280 && above > below;
  Object.assign(panel.style, {
    width: `${width}px`,
    left: `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`,
    top: up ? "auto" : `${rect.bottom + GAP}px`,
    bottom: up ? `${window.innerHeight - rect.top + GAP}px` : "auto",
    maxHeight: `${Math.max(160, Math.min(up ? above : below, 384))}px`,
  });
}

/**
 * A button that opens a searchable list. It sits in the browser's top layer, so a dialog can't clip it.
 * The caller filters the choices, because some come from the server.
 */
export function Dropdown({ id, name, value, children, choices, query, onQuery, onPick, placeholder, heading, note, busy = false, className = "field", describedBy }: {
  id?: string; name: string; value: string; children: ReactNode; choices: Choice[]; query: string; onQuery: (query: string) => void;
  onPick: (value: string) => void; placeholder: string; heading?: string; note?: string; busy?: boolean; className?: string; describedBy?: string;
}) {
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const current = Math.min(active, choices.length - 1);

  useEffect(() => {
    if (!open) return;
    const move = () => button.current && panel.current && place(button.current, panel.current);
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    window.visualViewport?.addEventListener("resize", move);
    return () => {
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
      window.visualViewport?.removeEventListener("resize", move);
    };
  }, [open]);

  const go = (index: number) => {
    setActive(index);
    document.getElementById(`${panelId}-${index}`)?.scrollIntoView({ block: "nearest" });
  };
  const pick = (choice?: Choice) => {
    if (!choice || busy) return;
    onPick(choice.value);
    panel.current?.hidePopover();
  };

  return (
    <>
      <button
        ref={button} id={id} type="button" popoverTarget={panelId} aria-haspopup="listbox"
        aria-label={`${name}: ${value || "empty"}`} aria-describedby={describedBy}
        className={`${className} flex items-center gap-2 text-left`}
      >
        {children}
        <ChevronDown className="ml-auto size-4 shrink-0 opacity-60" />
      </button>
      <div
        ref={panel} id={panelId} popover="auto"
        className="fixed m-0 flex-col overflow-hidden rounded-xl border border-line bg-surface p-0 text-left text-ink shadow-xl [&:popover-open]:flex"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return;
          place(button.current!, panel.current!);
          onQuery("");
          setActive(Math.max(0, choices.findIndex((choice) => choice.value === value)));
          // The browser focuses the search box as it opens, so the box has to be there already.
          flushSync(() => setOpen(true));
        }}
        onToggle={(event) => event.newState === "closed" && setOpen(false)}
      >
        {open && (
          <>
            <div className="flex items-center gap-2 border-b border-line bg-sunken px-3">
              <Search className="size-4 shrink-0 text-muted" />
              <input
                ref={autofocus} type="text" role="combobox" aria-label={placeholder} aria-expanded aria-controls={`${panelId}-list`} aria-autocomplete="list"
                aria-activedescendant={choices.length ? `${panelId}-${current}` : undefined}
                autoComplete="off" spellCheck={false} placeholder={placeholder} value={query} maxLength={200}
                className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-muted sm:text-[0.9375rem]"
                onChange={(event) => { onQuery(event.target.value); setActive(0); }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === "ArrowDown") go((current + 1) % choices.length || 0);
                  else if (event.key === "ArrowUp") go((current - 1 + choices.length) % choices.length || 0);
                  else if (event.key === "Enter") pick(choices[current]);
                  // Closes only the list, not the dialog behind it.
                  else if (event.key === "Escape") panel.current?.hidePopover();
                  else if (event.key === "Tab") { panel.current?.hidePopover(); return; }
                  else return;
                  event.preventDefault();
                  event.stopPropagation();
                }}
              />
            </div>
            <div className="overflow-y-auto p-1.5">
              {heading && choices.length > 0 && <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted">{heading}</p>}
              <ul id={`${panelId}-list`} role="listbox" aria-label={name}>
                {choices.map((choice, index) => (
                  <li
                    key={choice.value} id={`${panelId}-${index}`} role="option" aria-selected={choice.value === value}
                    className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-[0.9375rem] sm:min-h-9 ${index === current ? "bg-sunken" : ""}`}
                    onPointerMove={() => index !== current && setActive(index)}
                    // Keeps the search box focused while clicking.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(choice)}
                  >
                    {choice.content}
                    {choice.value === value && <Check className="ml-auto size-4 shrink-0 text-accent" />}
                  </li>
                ))}
              </ul>
              {note && <p role="status" className="px-2 py-1.5 text-sm text-muted">{note}</p>}
            </div>
          </>
        )}
      </div>
    </>
  );
}

const HUES: Record<string, number> = {
  published: 150, accepted: 185, under_review: 75, preprint: 250,
  research: 250, extracurricular: 300, work: 50, teaching: 185, award: 85, project: 150, service: 0,
  contacted: 250, in_conversation: 300, applying: 75, submitted: 185, interview: 345, admitted: 150, declined: 25,
  dream: 300, target: 250, likely: 150, asked: 75, agreed: 250,
  funded: 150, advisor_funded: 185, fellowship_expected: 75, not_guaranteed: 50, self_funded: 25,
};

/** One option as a colored tag. Options without a hue, such as "In progress", are gray. */
export function OptionPill({ value }: { value: string }) {
  const hue = HUES[value];
  return <span className="tag" style={{ [hue === undefined ? "--chroma" : "--hue"]: hue ?? 0 } as CSSProperties}>{title(value)}</span>;
}

export function SelectInput<T extends string>({ options, value, onChange, ...rest }: {
  id?: string; name: string; options: readonly T[]; value: T; onChange: (value: T) => void; className?: string; describedBy?: string;
}) {
  const [query, setQuery] = useState("");
  const shown = options.filter((option) => title(option).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Dropdown
      {...rest} value={value} query={query} onQuery={setQuery} onPick={(next) => onChange(next as T)}
      placeholder="Search" heading="Select an option" note={shown.length ? undefined : "No matches"}
      choices={shown.map((option) => ({ value: option, content: <OptionPill value={option} /> }))}
    >
      <OptionPill value={value} />
    </Dropdown>
  );
}
