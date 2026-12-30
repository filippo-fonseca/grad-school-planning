"use client";

import { FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SiteIcon, initials } from "@/components/site-icon";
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

/** Suggests universities while typing, and shows the logo that will be used. */
export function SchoolInput({ id, value, onChange, ...rest }: Omit<React.ComponentProps<"input">, "value" | "onChange"> & { id: string; value: string; onChange: (school: string) => void }) {
  const [settled, setSettled] = useState(value);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSettled(value);
      try {
        const response = await fetch(`/api/schools?q=${encodeURIComponent(value)}`, { signal: controller.signal });
        if (response.ok) setNames(await response.json());
      } catch {
        // Suggestions are optional: any name can be typed.
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [value]);

  return (
    <div className="flex items-center gap-2">
      <SiteIcon key={settled} school={settled} fallback={initials(settled || "?")} className="size-10" />
      <input {...rest} id={id} list={`${id}-names`} autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} />
      <datalist id={`${id}-names`}>{names.map((name) => <option key={name} value={name} />)}</datalist>
    </div>
  );
}

const MAX_BYTES = 20 * 1024 * 1024;

export const fileName = (path: string) => path.split("/").pop()!.replace(/^[0-9a-f-]{36}-/, "");

/** Uploads straight to private storage, then hands back the path to save. */
export function FileInput({ id, kind, value, onChange, onBusy }: {
  id: string; kind: "pdf" | "image"; value: string | null; onChange: (path: string | null) => void; onBusy: (busy: boolean) => void;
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
        {value && kind === "image" && (
          // eslint-disable-next-line @next/next/no-img-element -- private file behind a redirect
          <img src={`/api/files/${value}`} alt="" className="size-12 rounded-full object-cover" />
        )}
        {value && kind === "pdf" && <span className="flex min-w-0 items-center gap-1.5 text-sm"><FileText className="size-4 shrink-0" /><span className="truncate">{fileName(value)}</span></span>}
        <label htmlFor={id} className="btn cursor-pointer focus-within:outline-2 focus-within:outline-accent">
          {status.uploading ? "Uploading" : value ? "Replace" : kind === "pdf" ? "Choose a PDF" : "Choose a photo"}
          <input
            id={id} type="file" accept={accept} className="sr-only" disabled={status.uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
        {value && <button type="button" className="text-sm text-muted underline underline-offset-4" onClick={() => onChange(null)}>Remove</button>}
      </div>
      {status.error && <p role="alert" className="mt-1.5 text-sm text-danger">{status.error}</p>}
    </div>
  );
}
