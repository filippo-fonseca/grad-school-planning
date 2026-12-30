"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { deleteAccountAction } from "@/lib/actions";
import { changeEmail, changePassword } from "@/lib/auth-actions";

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly aria-label={label} value={value} className="field font-mono text-sm" onFocus={(event) => event.target.select()} />
      <button type="button" className="btn" onClick={async () => { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function EmailForm() {
  const [state, submit, pending] = useActionState(changeEmail, {});
  return (
    <form action={submit} className="grid gap-2">
      <div className="flex gap-2">
        <input name="email" type="email" aria-label="New login email" placeholder="New login email" autoComplete="email" required className="field" />
        <button className="btn" disabled={pending}>Change email</button>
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
