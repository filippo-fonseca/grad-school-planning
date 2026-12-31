import { Bot, CalendarClock, LayoutTemplate, Lock } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { FolioPage } from "@/components/folio";
import { TopBar } from "@/components/top-bar";
import { GithubMark } from "@/components/brand";
import { sampleFolio } from "@/lib/sample";
import { getUser } from "@/lib/supabase/server";

const POINTS = [
  { icon: LayoutTemplate, title: "Already laid out", text: "Bio, interests, papers, activities, resume. Every section has its place, so you only fill in what's yours." },
  { icon: CalendarClock, title: "Labs and deadlines together", text: "Who runs each lab, what they do, why it fits, what's left to send and how many days remain." },
  { icon: Bot, title: "Your AI agent can edit it", text: "Connect Claude or any MCP client. Copy a ready-made prompt, and it can fill in your page or find you labs." },
  { icon: Lock, title: "Private to you", text: "It reads like a public profile, but only you can open it. Export or delete everything at any time." },
];

export default async function Home() {
  await connection();
  const user = await getUser();
  const start = user ? { href: "/profile", text: "Open your page" } : { href: "/signup", text: "Start your page" };
  return (
    <>
      <TopBar>
        {!user && <Link className="btn border-transparent bg-transparent" href="/login">Log in</Link>}
        <Link className="btn btn-primary" href={start.href}>{start.text}</Link>
      </TopBar>
      <main>
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-6 sm:pt-20">
          <h1 className="max-w-3xl text-5xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">Everything you bring to grad school, on one page</h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-muted">Gradfolio is a researcher profile you keep for yourself: your work on top, your target labs and deadlines underneath.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="btn btn-primary min-h-11 px-5 text-base" href={start.href}>{start.text}</Link>
            <Link className="btn min-h-11 px-5 text-base" href="/demo">See a finished one</Link>
          </div>
        </section>

        <section aria-label="Example page" className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="relative h-[34rem] overflow-hidden rounded-t-3xl border border-b-0 border-line bg-bg" inert>
            <FolioPage folio={sampleFolio(new Date())} seed="maya" editable={false} showPlanning={false} />
            <div className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-bg to-transparent" />
          </div>
        </section>

        <section aria-label="What it does" className="border-t border-line bg-surface">
          <ul className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <Icon className="size-6 text-accent" aria-hidden />
                <h2 className="mt-3 text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-pretty text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <p>Free and open source under the MIT license.</p>
          <a className="flex items-center gap-2 hover:text-ink" href="https://github.com/filippo-fonseca/grad-school-planning"><GithubMark />Source code</a>
        </div>
      </footer>
    </>
  );
}
