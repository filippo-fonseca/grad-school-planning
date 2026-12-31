import { Eye, Gauge, PencilLine, Settings, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FolioPage } from "@/components/folio";
import { GithubCard } from "@/components/github-card";
import { TopBar } from "@/components/top-bar";
import { loadFolio } from "@/lib/store";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your page" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const preview = (await searchParams).view === "preview";
  const folio = await loadFolio(await createClient());
  const username = folio.profile.github_username;

  return (
    <>
      <TopBar home="/profile">
        {preview ? (
          <Link className="btn btn-primary" href="/profile"><PencilLine className="size-4" />Back to editing</Link>
        ) : (
          <>
            <a className="btn border-transparent bg-transparent max-sm:hidden" href="#planning">Planning</a>
            <Link className="btn max-sm:px-2.5" href="/chances" title="Your chances"><Gauge className="size-4" /><span className="max-sm:sr-only">Chances</span></Link>
            <Link className="btn max-sm:px-2.5" href="/prompts" title="Prompts for your agent"><Sparkles className="size-4" /><span className="max-sm:sr-only">Agent prompts</span></Link>
            <Link className="btn" href="/profile?view=preview"><Eye className="size-4" />Preview</Link>
            <Link className="btn px-2" href="/settings" aria-label="Settings" title="Settings"><Settings className="size-4.5" /></Link>
          </>
        )}
      </TopBar>
      <main>
        <FolioPage
          folio={folio} seed={user.id} editable={!preview} showPlanning={!preview}
          github={username && <Suspense><GithubCard username={username} selection={folio.profile.github_repos} /></Suspense>}
        />
      </main>
    </>
  );
}
