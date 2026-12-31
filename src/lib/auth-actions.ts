"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AUTH_PROVIDERS } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; notice?: string };

async function callbackUrl(next: string) {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  const protocol = list.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  // Supabase only follows redirects on its allow list, so a forged host goes nowhere.
  return `${protocol}://${host}/auth/callback?next=${encodeURIComponent(next)}`;
}

const credentials = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use a password with at least 8 characters."),
});

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "That email and password don't match an account." };
  const supabase = await createClient();
  let { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error?.code === "invalid_credentials") {
    // It may be one of the account's linked emails. This gives the main one back only if the password is right.
    const { email, password } = parsed.data;
    const { data: main } = await supabase.rpc("main_email_for_login", { linked_email: email, password });
    if (main) ({ error } = await supabase.auth.signInWithPassword({ email: main, password }));
  }
  if (error?.code === "email_not_confirmed") return { error: "Confirm your email first. The link is in your inbox." };
  if (error?.status === 429) return { error: "Too many attempts. Wait a minute and try again." };
  if (error) return { error: "That email and password don't match an account." };
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.extend({ name: z.string().trim().min(1, "Add your name.").max(120) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const next = safeNext(String(form.get("next") ?? ""));
  const { email, password, name } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { data: { full_name: name }, emailRedirectTo: await callbackUrl(next) },
  });
  // With email confirmation on, Supabase reports a repeat sign-up as a user with no identities and sends nothing.
  if (error?.code === "user_already_exists" || data.user?.identities?.length === 0) return { error: "That email already has an account. Log in instead." };
  if (error?.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
  if (error?.status === 429) return { error: "Too many sign-ups right now. Try again in a few minutes." };
  if (error) return { error: "Couldn't create the account. Try again." };
  if (!data.session) return { notice: `Check ${email} for a link to finish signing up.` };
  redirect(next);
}

export async function signInWithProvider(form: FormData) {
  const provider = AUTH_PROVIDERS.find((name) => name === form.get("provider"));
  if (!provider) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider, options: { redirectTo: await callbackUrl(safeNext(String(form.get("next") ?? ""))) },
  });
  redirect(error ? "/login?error=provider" : data.url!);
}

export async function requestReset(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: await callbackUrl("/settings#password") });
  return { notice: `If ${email.data} has an account, a reset link is on its way.` };
}

export async function changePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = credentials.shape.password.safeParse(form.get("password"));
  if (!password.success) return { error: password.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error?.code === "same_password") return { error: "That's already your password." };
  if (error) return { error: "Couldn't change the password. Log in again and retry." };
  return { notice: "Password changed." };
}

export async function changeEmail(_: AuthState, form: FormData): Promise<AuthState> {
  const email = credentials.shape.email.safeParse(form.get("email"));
  if (!email.success) return { error: email.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ email: email.data }, { emailRedirectTo: await callbackUrl("/settings") });
  if (error?.code === "email_exists") return { error: "Another account already uses that email." };
  if (error?.status === 429) return { error: "Too many emails sent. Wait a few minutes and try again." };
  if (error) return { error: "Couldn't change the email. Try again." };
  return { notice: `Open the link sent to ${email.data}. If your current email gets one too, open both.` };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
