import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { CopyButton } from "@/components/copy-button";
import { TopBar } from "@/components/top-bar";
import { PROMPTS } from "@/lib/prompts";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Prompts for your agent" };

export default async function PromptsPage() {
  const user = await getUser();
  return (
    <>
      <TopBar home={user ? "/profile" : "/"}>
        {user ? <><Link className="btn" href="/profile">Back to your page</Link><AccountMenu email={user.email} /></> : <Link className="btn btn-primary" href="/signup">Start your page</Link>}
      </TopBar>
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Prompts for your agent</h1>
        <p className="mt-3 text-pretty text-muted">
          <Link href="/settings#agent" className="text-accent underline underline-offset-4">Connect your agent</Link> once, then copy a prompt and paste it in. Change any part you like, starting with what&apos;s in [brackets].
        </p>
        <ul className="mt-8 grid gap-4">
          {PROMPTS.map(({ id, title, about, text }) => (
            <li key={id} id={id} className="card p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">{title}</h2>
                  <p className="text-pretty text-muted">{about}</p>
                </div>
                <CopyButton value={text} name={`the prompt: ${title}`} className="btn-primary shrink-0" />
              </div>
              <details className="group mt-3">
                <summary className="flex w-fit list-none items-center gap-1 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="size-4 transition-transform group-open:rotate-90" />Read the prompt
                </summary>
                <p className="mt-3 rounded-xl bg-sunken p-4 text-[0.9375rem] leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>
              </details>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
