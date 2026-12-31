import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AccountMenu } from "@/components/account-menu";
import { GithubMark } from "@/components/brand";
import { FolioPage } from "@/components/folio";
import { TopBar } from "@/components/top-bar";
import { sampleFolio } from "@/lib/sample";
import { getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const POINTS = [
  { title: "Show what you've done", text: "Your papers, projects, activities and resume, laid out like a public profile. The layout is ready. You just fill it in." },
  { title: "Plan where you're going", text: "Every lab you're aiming for, with its deadline, your to-do list and your recommendation letters." },
  { title: "Get help from your AI", text: "Connect Claude or another assistant, then ask it to fill in your page or find labs that fit you." },
];

export default async function Home() {
  await connection();
  const user = await getUser();
  const start = (
    <Link className="btn btn-primary min-h-12 rounded-full px-7 text-base" href={user ? "/profile" : "/signup"}>
      {user ? "Open your page" : "Start your page"}
    </Link>
  );
  return (
    <>
      <TopBar>
        {user ? <AccountMenu email={user.email} /> : <Link className="btn border-transparent bg-transparent" href="/login">Log in</Link>}
      </TopBar>
      <main>
        <section className="mx-auto max-w-3xl px-4 pt-20 pb-16 text-center sm:px-6 sm:pt-28 sm:pb-20">
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight sm:text-6xl">Applying to grad school is a lot. <span className="block">Keep it all on one page.</span></h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-pretty text-muted sm:text-xl">Gradfolio is a private home for your research, your target labs and every deadline.</p>
          <div className="mt-9">{start}</div>
          <Link className="mt-5 inline-block text-muted underline underline-offset-4 hover:text-ink" href="/demo">See a finished one</Link>
        </section>

        <section aria-label="Example page" className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="relative h-[30rem] overflow-hidden rounded-3xl border border-line bg-bg shadow-xl shadow-ink/5" inert>
            <div className="lg:[zoom:0.85]"><FolioPage folio={sampleFolio(new Date())} seed="maya" editable={false} showPlanning={false} /></div>
            <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-bg to-transparent" />
          </div>
        </section>

        <section aria-label="What it does" className="mx-auto grid max-w-xl gap-12 px-4 py-24 sm:px-6 sm:py-32">
          {POINTS.map(({ title, text }) => (
            <div key={title}>
              <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
              <p className="mt-2 text-lg leading-relaxed text-pretty text-muted">{text}</p>
            </div>
          ))}
        </section>

        <section className="mx-auto max-w-xl px-4 pb-28 text-center sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Free, and only you can see it.</h2>
          <div className="mt-7">{start}</div>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <p>Open source under the MIT license.</p>
          <a className="flex items-center gap-2 hover:text-ink" href="https://github.com/filippo-fonseca/grad-school-planning"><GithubMark />Source code</a>
        </div>
      </footer>
    </>
  );
}
