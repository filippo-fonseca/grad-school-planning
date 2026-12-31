"use client";

import { Pencil, Plus, X } from "lucide-react";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { SelectInput } from "@/components/dropdown";
import { FileInput, SchoolInput, TagsInput } from "@/components/form-inputs";
import { SiteIcon, initials, schoolMark } from "@/components/site-icon";
import { deleteItemAction, lookupDoiAction, saveItemAction, saveProfileAction } from "@/lib/actions";
import { detectVenue, domainOf } from "@/lib/venues";
import { FORMS, type Field, type FormKind } from "@/lib/forms";

type Values = Record<string, unknown>;
type Target = { kind: FormKind; item: (Values & { id?: string }) | null };

const EditorContext = createContext<((kind: FormKind, item?: object | null) => void) | null>(null);

/** Opens an edit form, or null when the page is read-only. */
export const useEditor = () => use(EditorContext);

export function EditorProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const open = useCallback((kind: FormKind, item: object | null = null) => setTarget({ kind, item: item as Target["item"] }), []);
  return (
    <EditorContext value={enabled ? open : null}>
      {children}
      {target && <EditDialog target={target} close={() => setTarget(null)} />}
    </EditorContext>
  );
}

export function EditButton({ kind, item, name }: { kind: FormKind; item: object; name: string }) {
  const open = useEditor();
  if (!open) return null;
  return (
    <button type="button" aria-label={`Edit ${name}`} title="Edit" onClick={() => open(kind, item)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink">
      <Pencil className="size-4" />
    </button>
  );
}

/** `start` fills in some fields of the new item. */
export function AddButton({ kind, start, children }: { kind: FormKind; start?: object; children: ReactNode }) {
  const open = useEditor();
  if (!open) return null;
  return <button type="button" className="btn" onClick={() => open(kind, start)}><Plus className="size-4" />{children}</button>;
}

const localToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

const EMPTY: Partial<Record<NonNullable<Field["type"]>, unknown>> = { tags: [], checkbox: false, number: null, pdf: null, image: null, logo: null };

function initialValues({ kind, item }: Target): Values {
  const { fields, defaults } = FORMS[kind];
  return Object.fromEntries(
    fields.map(({ name, type = "text" }) => [
      name, item?.[name] ?? defaults[name] ?? (name === "posted_on" ? localToday() : type in EMPTY ? EMPTY[type] : ""),
    ]),
  );
}

function EditDialog({ target, close }: { target: Target; close: () => void }) {
  const { kind, item } = target;
  const { noun, fields } = FORMS[kind];
  const ref = useRef<HTMLDialogElement>(null);
  const initial = useMemo(() => initialValues(target), [target]);
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<"discard" | "delete" | null>(null);
  const [uploads, setUploads] = useState(0);
  const [pending, start] = useTransition();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const set = (patch: Values) => setValues((current) => ({ ...current, ...patch }));
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const requestClose = () => (dirty ? setConfirming("discard") : close());

  const submit = (work: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setError("");
      try {
        const result = await work();
        if (result.ok) close();
        else setError(result.error.replace(/^(\w+)[\w.]*: /, (prefix, name) => { const field = fields.find((entry) => entry.name === name); return field ? `${field.label}: ` : prefix; }));
      } catch {
        setError("Couldn't reach the server. Your changes are still here, so try again.");
      }
    });

  return (
    <dialog
      ref={ref} aria-labelledby="edit-title"
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
      // Chrome closes on a second Escape even when the first was prevented.
      onClose={close}
      className="m-auto max-h-[min(92dvh,56rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-bg text-ink shadow-2xl open:flex open:flex-col"
    >
      <header className="flex items-center justify-between border-b border-line px-5 py-3">
        <h2 id="edit-title" className="text-lg font-semibold">{item?.id || kind === "profile" ? `Edit ${noun}` : `Add ${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}`}</h2>
        <button type="button" aria-label="Close" onClick={requestClose} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-sunken"><X className="size-5" /></button>
      </header>

      <form
        id="edit-form" className="grid grid-cols-2 gap-x-4 gap-y-5 overflow-y-auto px-5 py-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit(() => (kind === "profile" ? saveProfileAction(values) : saveItemAction(kind, item?.id ?? null, values)));
        }}
      >
        {kind === "publication" && !item?.id && <DoiImport onFound={set} />}
        {fields.map((field) => (
          <FieldRow key={field.name} field={field} value={values[field.name]} values={values} onChange={(value) => set({ [field.name]: value })} onFill={set}
            onBusy={(busy) => setUploads((count) => count + (busy ? 1 : -1))} />
        ))}
      </form>

      <footer className="border-t border-line px-5 py-3">
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        {confirming ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p role="alert" className="mr-auto text-sm">{confirming === "discard" ? "Discard your changes?" : `Delete this ${noun}? This can't be undone.`}</p>
            <button type="button" className="btn" onClick={() => setConfirming(null)}>{confirming === "discard" ? "Keep editing" : "Keep it"}</button>
            <button type="button" autoFocus className="btn text-danger" disabled={pending}
              onClick={() => (confirming === "discard" ? close() : kind !== "profile" && submit(() => deleteItemAction(kind, item!.id!)))}>
              {confirming === "discard" ? "Discard" : "Delete"}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {item?.id && kind !== "profile" && <button type="button" className="btn mr-auto text-danger" onClick={() => setConfirming("delete")}>Delete</button>}
            <button type="button" className="btn ml-auto" onClick={requestClose}>Cancel</button>
            <button type="submit" form="edit-form" className="btn btn-primary" disabled={pending || uploads > 0}>{pending ? "Saving" : "Save"}</button>
          </div>
        )}
      </footer>
    </dialog>
  );
}

function FieldRow({ field, value, values, onChange, onFill, onBusy }: { field: Field; value: unknown; values: Values; onChange: (value: unknown) => void; onFill: (values: Values) => void; onBusy: (busy: boolean) => void }) {
  const { name, type = "text", hint, half, required, placeholder } = field;
  const id = `field-${name}`;
  const width = half ? "col-span-2 sm:col-span-1" : "col-span-2";

  if (type === "checkbox") {
    return (
      <label className={`${width} flex items-center gap-2 text-sm font-medium`}>
        <input type="checkbox" className="size-4 accent-accent" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        {field.label}
      </label>
    );
  }

  const shared = { id, required, placeholder, className: "field", "aria-describedby": hint ? `${id}-hint` : undefined };
  const picker = { id, name: field.label, describedBy: shared["aria-describedby"] };
  return (
    <div className={`${width} grid content-start gap-1.5`}>
      <label htmlFor={id} className="text-sm font-medium">{field.label}</label>
      {type === "textarea" ? (
        <textarea {...shared} rows={field.rows} value={value as string} onChange={(event) => onChange(event.target.value)} />
      ) : type === "select" ? (
        <SelectInput {...picker} options={field.options!} value={value as string} onChange={onChange} />
      ) : type === "tags" ? (
        <TagsInput id={id} value={value as string[]} onChange={onChange} />
      ) : type === "pdf" || type === "image" ? (
        <FileInput id={id} kind={type} value={value as string | null} onChange={onChange} onBusy={onBusy} />
      ) : type === "logo" ? (
        <FileInput id={id} kind="image" value={value as string | null} onChange={onChange} onBusy={onBusy} preview={<ItemIcon values={values} />} revert="Use the default" />
      ) : type === "school" ? (
        <SchoolInput {...picker} required={required} placeholder={placeholder} value={value as string} onChange={(school, website) => {
          // A new school makes the old one's website wrong, even when the new one isn't known.
          const refill = field.fills && school !== value && (website || value);
          onFill({ [name]: school, ...(refill ? { [field.fills!]: website ?? "" } : {}) });
        }} />
      ) : type === "number" ? (
        <input {...shared} type="number" min={1900} max={2100} value={(value as number | null) ?? ""} onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)} />
      ) : (
        <input {...shared} type={type} value={value as string} onChange={(event) => onChange(event.target.value)} />
      )}
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** The logo as the page will show it, following the form as it changes. */
function ItemIcon({ values }: { values: Values }) {
  const { logo_path, url, title, venue, doi } = values as Record<string, string | null>;
  const publisher = "venue" in values ? detectVenue({ url, venue: venue ?? "", doi }) : null;
  const school = values.school ?? values.university ?? values.organization;
  return (
    <SiteIcon path={logo_path} domain={publisher?.domain ?? domainOf(url)} school={school as string | undefined} color={publisher?.color}
      fallback={publisher?.short ?? ("organization" in values || "venue" in values ? initials(String(school || venue || title || "")) : schoolMark)} className="size-12" />
  );
}

function DoiImport({ onFound }: { onFound: (values: Values) => void }) {
  const [doi, setDoi] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const find = () =>
    start(async () => {
      const result = await lookupDoiAction(doi);
      setError(result.ok ? "" : result.error);
      if (result.ok) onFound(result.data);
    });
  return (
    <div className="col-span-2 rounded-xl bg-sunken p-4">
      <label htmlFor="doi-import" className="text-sm font-medium">Have a DOI? Paste it to fill this in.</label>
      <div className="mt-2 flex gap-2">
        <input id="doi-import" className="field" value={doi} placeholder="10.1038/nature14539" onChange={(event) => setDoi(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); find(); } }} />
        <button type="button" className="btn" disabled={pending || !doi.trim()} onClick={find}>{pending ? "Looking" : "Fill in"}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
