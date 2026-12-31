import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChancesPage } from "@/components/chances";
import { TopBar } from "@/components/top-bar";
import { buildChances } from "@/lib/chances";
import { sampleFolio } from "@/lib/sample";
import { sampleChances } from "@/lib/sample-chances";

export const metadata: Metadata = { title: "Example chances" };

export default async function DemoChances() {
  await connection();
  const now = new Date();
  const folio = sampleFolio(now);
  return (
    <>
      <TopBar>
        <Link className="btn" href="/demo">Back to the example page</Link>
        <Link className="btn btn-primary max-sm:hidden" href="/signup">Start your page</Link>
      </TopBar>
      <main><ChancesPage chances={buildChances(folio, sampleChances(folio, now))} accent={folio.profile.accent} editable={false} /></main>
    </>
  );
}
