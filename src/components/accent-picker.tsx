"use client";

import { Check, ImageIcon, Palette, Pipette } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { saveProfileAction } from "@/lib/actions";
import { SWATCHES } from "@/lib/accent";
import { ACCENTS, label } from "@/lib/schema";

/** Colors change on the page at once, and are saved after a short pause. */
export function AccentPicker({ accent, onChange, onBanner }: { accent: string; onChange: (accent: string) => void; onBanner: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const custom = accent.startsWith("#");

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const pick = (next: string) => {
    onChange(next);
    clearTimeout(timer.current);
    // Dragging in the color wheel fires many changes, and only the last one matters.
    timer.current = setTimeout(async () => {
      const result = await saveProfileAction({ accent: next }).catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
      setError(result.ok ? "" : `Not saved. ${result.error}`);
    }, 400);
  };

  return (
    <div ref={box} className="absolute top-3 right-3">
      <button type="button" aria-expanded={open} aria-controls="accent-panel" onClick={() => setOpen(!open)} className="btn text-ink"><Palette className="size-4" />Customize</button>
      {open && (
        <div id="accent-panel" className="absolute right-0 z-10 mt-2 w-max rounded-xl border border-line bg-surface p-3 text-ink shadow-lg">
          <p className="mb-2 text-sm font-medium">Page color</p>
          <div role="group" aria-label="Page color" className="flex gap-2">
            {ACCENTS.map((name) => (
              <button key={name} type="button" aria-label={label(name)} title={label(name)} aria-pressed={accent === name} onClick={() => pick(name)}
                className="grid size-8 place-items-center rounded-full text-white" style={{ background: SWATCHES[name] }}>
                {accent === name && <Check className="size-4" />}
              </button>
            ))}
            <label title="Any color" className="relative grid size-8 place-items-center rounded-full border border-line focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
              style={custom ? { background: accent, color: "#fff" } : undefined}>
              {custom ? <Check className="size-4 mix-blend-difference" /> : <Pipette className="size-4" />}
              <input type="color" aria-label="Any color" value={custom ? accent : SWATCHES[accent as keyof typeof SWATCHES]} onChange={(event) => pick(event.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
          </div>
          <button type="button" className="btn mt-3 w-full justify-center" onClick={() => { setOpen(false); onBanner(); }}><ImageIcon className="size-4" />Banner image</button>
          {error && <p role="alert" className="mt-2 max-w-60 text-sm text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}
