import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { safeNext } from "@/lib/safe-next";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  link: "That link has expired or was already used. Try again.",
  provider: "That login didn't go through. Try again.",
};

export default async function Page({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const target = safeNext(typeof next === "string" ? next : null);
  if (await getUser()) redirect(target);
  return <AuthForm mode="login" next={target} error={typeof error === "string" ? ERRORS[error] : undefined} />;
}
