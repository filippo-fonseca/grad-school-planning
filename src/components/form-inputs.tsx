"use client";

import { FileText, Plus, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Dropdown, type Choice } from "@/components/dropdown";
import { SiteIcon, schoolMark } from "@/components/site-icon";
import { createClient } from "@/lib/supabase/client";

export function TagsInput({ id, value, onChange }: { id: string; value: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const fresh = text.split(",").map((tag) => tag.trim().slice(0, 254)).filter(Boolean);
    onChange([...new Set([...value, ...fresh])]);
    setDraft("");
  };
  return (
    <div className="field flex flex-wrap items-center gap-1.5 focus-within:outline-2 focus-within:-outline-offset-1 focus-within:outline-accent">
      {value.map((tag) => (
        <span key={tag} className="pill pill-accent pr-1">
          {tag}
          <button type="button" aria-label={`Remove ${tag}`} className="rounded-full p-0.5" onClick={() => onChange(value.filter((item) => item !== tag))}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id} value={draft} className="min-w-32 flex-1 bg-transparent outline-none"
        placeholder={value.length ? "" : "Type one, then press Enter"}
        onChange={(event) => (event.target.value.includes(",") ? add(event.target.value) : setDraft(event.target.value))}
        onBlur={() => draft.trim() && add(draft)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            add(draft);
          } else if (event.key === "Backspace" && !draft) onChange(value.slice(0, -1));
        }}
      />
    </div>
  );
}

const pickLogo = (school: string) => <SiteIcon school={school} fallback={schoolMark} className="size-6" />;

type Found = { schools: { name: string; website: string }[]; website: string | null };
const NOTHING: Found = { schools: [], website: null };

/** Searches universities by name, with their logos. Any other name can be used as typed. */
export function SchoolInput({ id, name, value, onChange, required, placeholder, describedBy }: {
  id: string; name: string; value: string; onChange: (school: string, website: string | null) => void; required?: boolean; placeholder?: string; describedBy?: string;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found & { query: string }>({ query: "", ...NOTHING });
  const typed = query.trim();

  useEffect(() => {
    if (!typed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let result = NOTHING;
      try {
        const response = await fetch(`/api/schools?v=2&q=${encodeURIComponent(typed)}`, { signal: controller.signal });
        if (response.ok) result = await response.json();
      } catch {
        // Suggestions are optional: any name can be typed.
      }
      if (!controller.signal.aborted) setFound({ query: typed, ...result });
    }, 120);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [typed]);

  // The last results stay up while the next ones load, so the list doesn't flicker.
  const names = typed ? found.schools.map((school) => school.name) : value ? [value] : [];
  const choices: Choice[] = names.map((school) => ({
    value: school, content: <>{pickLogo(school)}<span className="min-w-0 wrap-anywhere">{school}</span></>,
  }));
  const busy = Boolean(typed) && found.query !== typed;
  if (typed && !busy && !names.some((school) => school.toLowerCase() === typed.toLowerCase())) {
    choices.push({ value: typed, content: <><Plus className="mx-1 size-4 shrink-0 text-muted" /><span className="min-w-0 wrap-anywhere">Use &ldquo;{typed}&rdquo;</span></> });
  }
  if (!typed && value && !required) choices.push({ value: "", content: <><X className="mx-1 size-4 shrink-0 text-muted" />Clear</> });

  return (
    <Dropdown
      id={id} name={name} value={value} describedBy={describedBy} choices={choices} busy={busy}
      query={query} onQuery={setQuery} onPick={(school) => onChange(school, typed ? found.schools.find(({ name }) => name === school)?.website ?? found.website : null)} placeholder="Search universities"
      note={typed ? undefined : "Type a name or a short form, such as MIT"}
    >
      {value ? <>{pickLogo(value)}<span className="min-w-0 truncate">{value}</span></> : <span className="text-muted">{placeholder ?? "Choose a university"}</span>}
    </Dropdown>
  );
}

const MAX_BYTES = 20 * 1024 * 1024;

export const fileName = (path: string) => path.split("/").pop()!.replace(/^[0-9a-f-]{36}-/, "");

/** Uploads straight to private storage, then hands back the path to save. */
export function FileInput({ id, kind, value, onChange, onBusy, preview, revert = "Remove" }: {
  id: string; kind: "pdf" | "image"; value: string | null; onChange: (path: string | null) => void; onBusy: (busy: boolean) => void; 
  /** Shown beside the button, in place of the round photo. */
  preview?: ReactNode; revert?: string;
}) {
  const [status, setStatus] = useState<{ uploading?: boolean; error?: string }>({});
  const accept = kind === "pdf" ? "application/pdf" : "image/png,image/jpeg,image/webp";

  async function upload(file: File) {
    if (!accept.split(",").includes(file.type)) {
      return setStatus({ error: kind === "pdf" ? "Choose a PDF." : "Choose a PNG, JPEG or WebP image." });
    }
    if (file.size > MAX_BYTES) return setStatus({ error: "That file is over 20 MB." });
    setStatus({ uploading: true });
    onBusy(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getClaims();
      if (!data) throw new Error("Signed out");
      const safeName = file.name.replace(/[^\w.-]+/g, "-").slice(-80);
      const path = `${data.claims.sub}/${crypto.randomUUID()}-${safeName}`;
      const { error } = await supabase.storage.from("files").upload(path, file, { contentType: file.type });
      if (error) throw error;
      onChange(path);
      setStatus({});
    } catch {
      setStatus({ error: "The upload didn't go through. Try again." });
    } finally {
      onBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {preview}
        {value && kind === "image" && preview === undefined && (
          // eslint-disable-next-line @next/next/no-img-element -- private file behind a redirect
          <img src={`/api/files/${value}`} alt="" className="size-12 rounded-full object-cover" />
        )}
        {value && kind === "pdf" && <span className="flex min-w-0 items-center gap-1.5 text-sm"><FileText className="size-4 shrink-0" /><span className="truncate">{fileName(value)}</span></span>}
        <label htmlFor={id} className="btn cursor-pointer focus-within:outline-2 focus-within:outline-accent">
          {status.uploading ? "Uploading" : value ? "Replace" : kind === "pdf" ? "Choose a PDF" : preview === undefined ? "Choose a photo" : "Choose an image"}
          <input
            id={id} type="file" accept={accept} className="sr-only" disabled={status.uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        {value && <button type="button" className="text-sm text-muted underline underline-offset-4" onClick={() => onChange(null)}>{revert}</button>}
      </div>
      {status.error && <p role="alert" className="mt-1.5 text-sm text-danger">{status.error}</p>}
    </div>
  );
}
