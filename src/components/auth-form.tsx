"use client";

import Link from "next/link";
import { useActionState } from "react";
import { GithubMark } from "@/components/brand";
import { requestReset, signIn, signInWithProvider, signUp, type AuthState } from "@/lib/auth-actions";
import { AUTH_PROVIDERS } from "@/lib/env";

const COPY = {
  login: { title: "Welcome back", button: "Log in", action: signIn },
  signup: { title: "Start your page", button: "Create account", action: signUp },
  forgot: { title: "Reset your password", button: "Send reset link", action: requestReset },
};

export function AuthForm({ mode, next, error }: { mode: keyof typeof COPY; next: string; error?: string }) {
  const { title, button, action } = COPY[mode];
  const [state, submit, pending] = useActionState<AuthState, FormData>(action, { error });
  const query = next === "/profile" ? "" : `?next=${encodeURIComponent(next)}`;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {mode === "signup" && <p className="mt-2 text-muted">Free, private to you, and open source.</p>}

      {mode !== "forgot" && AUTH_PROVIDERS.length > 0 && (
        <form action={signInWithProvider} className="mt-6 grid gap-2">
          <input type="hidden" name="next" value={next} />
          {AUTH_PROVIDERS.map((provider) => (
            <button key={provider} name="provider" value={provider} className="btn min-h-11">
              {provider === "github" && <GithubMark />} Continue with {provider === "github" ? "GitHub" : "Google"}
            </button>
          ))}
          <p className="mt-2 text-center text-sm text-muted">or use your email</p>
        </form>
      )}

      <form action={submit} className="mt-6 grid gap-4">
        <input type="hidden" name="next" value={next} />
        {mode === "signup" && (
          <label className="grid gap-1.5 text-sm font-medium">
            Name
            <input name="name" className="field" autoComplete="name" required maxLength={120} />
          </label>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Email
          <input name="email" type="email" className="field" autoComplete="email" required />
          {mode === "signup" && <span className="font-normal text-muted">Use one you&apos;ll keep after you graduate</span>}
        </label>
        {mode !== "forgot" && (
          <label className="grid gap-1.5 text-sm font-medium">
            Password
            <input
              name="password" type="password" className="field" required minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
            {mode === "signup" && <span className="font-normal text-muted">At least 8 characters</span>}
          </label>
        )}
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        {state.notice && <p role="status" className="text-sm text-accent">{state.notice}</p>}
        <button className="btn btn-primary min-h-11" disabled={pending}>{button}</button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {mode === "login" && (
          <>
            <Link className="text-accent underline underline-offset-4" href="/forgot">Forgot your password?</Link>
            <span className="mt-2 block">New here? <Link className="text-accent underline underline-offset-4" href={`/signup${query}`}>Create an account</Link></span>
          </>
        )}
        {mode === "signup" && <>Already have an account? <Link className="text-accent underline underline-offset-4" href={`/login${query}`}>Log in</Link></>}
        {mode === "forgot" && <Link className="text-accent underline underline-offset-4" href="/login">Back to log in</Link>}
      </p>
    </>
  );
}
