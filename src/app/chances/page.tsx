import { Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChancesPage } from "@/components/chances";
import { TopBar } from "@/components/top-bar";
import { loadChances } from "@/lib/chances-store";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your chances" };

export default async function Page() {
  if (!(await getUser())) redirect("/login?next=/chances");
  const { folio, chances } = await loadChances(await createClient());
  return (
    <>
      <TopBar home="/profile">
        <Link className="btn" href="/profile">Back to your page</Link>
        <Link className="btn px-2" href="/settings" aria-label="Settings" title="Settings"><Settings className="size-4.5" /></Link>
      </TopBar>
      <main><ChancesPage chances={chances} accent={folio.profile.accent} editable /></main>
    </>
  );
}
