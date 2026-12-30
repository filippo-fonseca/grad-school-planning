import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { FolioPage } from "@/components/folio";
import { TopBar } from "@/components/top-bar";
import { sampleFolio } from "@/lib/sample";

export const metadata: Metadata = { title: "Example page" };

export default async function Demo() {
  await connection(); // Deadlines are relative to today.
  return (
    <>
      <TopBar>
        <p className="text-sm text-muted max-sm:hidden">An example with invented people and labs</p>
        <Link className="btn btn-primary" href="/signup">Start your page</Link>
      </TopBar>
      <main><FolioPage folio={sampleFolio(new Date())} seed="maya" editable={false} showPlanning /></main>
    </>
  );
}
