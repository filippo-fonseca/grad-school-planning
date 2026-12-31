"use client";

import { useActionState, useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { SiteIcon } from "@/components/site-icon";
import { deleteAccountAction, saveProfileAction } from "@/lib/actions";
import { changeEmail, changePassword } from "@/lib/auth-actions";

export function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <input readOnly aria-label={label} value={value} className="field font-mono text-sm" onFocus={(event) => event.target.select()} />
      <CopyButton value={value} />
    </div>
  );
}

/** The main email comes from Supabase Auth. The linked ones are saved on the profile, and also log in. */
export function LinkedEmails({ main, linked }: { main: string; linked: string[] }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const save = (emails: string[]) => start(async () => {
    const result = await saveProfileAction({ emails }).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
    setError(result.ok ? "" : result.error.replace(/^emails[\w.]*: /, ""));
    if (result.ok) setDraft("");
  });
  const add = () => {
    const email = draft.trim().toLowerCase();
    if (email === main.toLowerCase() || linked.includes(email)) return setError("That email is already on your account.");
    save([...linked, email]);
  };
  const row = (email: string) => <><SiteIcon domain={email.split("@")[1]} fallback={email[0].toUpperCase()} className="size-8" /><span className="min-w-0 flex-1 truncate">{email}</span></>;
  return (
    <div className="grid gap-3">
      <ul className="divide-y divide-line rounded-xl border border-line px-3">
        <li className="flex min-h-13 items-center gap-3">{row(main)}<span className="pill">Main</span></li>
        {linked.map((email) => (
          <li key={email} className="flex min-h-13 items-center gap-3">
            {row(email)}
            <button type="button" className="text-sm text-muted underline underline-offset-4" aria-label={`Remove ${email}`} disabled={pending} onClick={() => save(linked.filter((item) => item !== email))}>Remove</button>
          </li>
        ))}
      </ul>
      {linked.length < 5 && (
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); add(); }}>
          <input type="email" aria-label="Another email" placeholder="you@school.edu" required maxLength={254} className="field" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button className="btn" disabled={pending}>Add email</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

export function EmailForm() {
  const [state, submit, pending] = useActionState(changeEmail, {});
  return (
    <form action={submit} className="grid gap-2">
      <div className="flex gap-2">
        <input name="email" type="email" aria-label="New main email" placeholder="New main email" autoComplete="email" required className="field" />
        <button className="btn" disabled={pending}>Change main email</button>
      </div>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.notice && <p role="status" className="text-sm text-accent">{state.notice}</p>}
    </form>
  );
}

export function PasswordForm() {
  const [state, submit, pending] = useActionState(changePassword, {});
  return (
    <form action={submit} className="grid gap-2">
      <div className="flex gap-2">
        <input name="password" type="password" aria-label="New password" placeholder="New password" autoComplete="new-password" minLength={8} required className="field" />
        <button className="btn" disabled={pending}>Change password</button>
      </div>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.notice && <p role="status" className="text-sm text-accent">{state.notice}</p>}
    </form>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); start(async () => { const result = await deleteAccountAction(); if (result && !result.ok) setError(result.error); }); }}>
      <label htmlFor="confirm-delete" className="text-sm">Type <strong>{email}</strong> to delete your account, your page and every file. This can&apos;t be undone.</label>
      <div className="flex gap-2">
        <input id="confirm-delete" className="field" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        <button className="btn text-danger" disabled={pending || typed.trim().toLowerCase() !== email.toLowerCase()}>Delete account</button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}
