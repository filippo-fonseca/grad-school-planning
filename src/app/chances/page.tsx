import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { ChancesPage } from "@/components/chances";
import { TopBar } from "@/components/top-bar";
import { loadChances } from "@/lib/chances-store";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your chances" };

export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/login?next=/chances");
  const { folio, chances } = await loadChances(await createClient());
  return (
    <>
      <TopBar home="/profile">
        <Link className="btn" href="/profile">Back to your page</Link>
        <AccountMenu email={user.email} />
      </TopBar>
      <main><ChancesPage chances={chances} accent={folio.profile.accent} editable /></main>
    </>
  );
}
