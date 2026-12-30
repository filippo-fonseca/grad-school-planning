import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CopyField, DeleteAccount, EmailForm, PasswordForm } from "@/components/settings-forms";
import { TopBar } from "@/components/top-bar";
import { revokeAgentAction } from "@/lib/actions";
import { signOut } from "@/lib/auth-actions";
import { formatDate } from "@/lib/dates";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const Block = ({ id, title, children }: { id?: string; title: string; children: ReactNode }) => (
  <section id={id} className="card grid gap-4 p-6"><h2 className="text-xl font-semibold">{title}</h2>{children}</section>
);

export default async function Settings() {
  const user = await getUser();
  if (!user) redirect("/login?next=/settings");
  const list = await headers();
  const endpoint = `${list.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${list.get("host")}/api/mcp`;
  const { data: grants } = await (await createClient()).auth.oauth.listGrants();

  return (
    <>
      <TopBar home="/profile"><Link className="btn" href="/profile">Back to your page</Link></TopBar>
      <main className="mx-auto grid max-w-2xl gap-5 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>

        <Block title="Connect your AI agent">
          <p className="text-pretty text-muted">Your agent can read and edit your whole page, planning included. Try asking it to add a paper by DOI, or to tell you what&apos;s due this month.</p>
          <CopyField label="MCP server address" value={endpoint} />
          <ul className="grid gap-3 text-[0.9375rem]">
            <li><strong className="font-semibold">Claude:</strong> open Settings, then Connectors, add a custom connector and paste the address.</li>
            <li className="grid gap-1.5"><span><strong className="font-semibold">Claude Code:</strong> run this, then approve the login with <code>/mcp</code>.</span>
              <CopyField label="Claude Code command" value={`claude mcp add --transport http gradfolio ${endpoint}`} /></li>
            <li><strong className="font-semibold">Anything else</strong> that supports remote MCP servers with OAuth: paste the address. No API key needed.</li>
          </ul>
          {grants && grants.length > 0 && (
            <div className="border-t border-line pt-4">
              <h3 className="font-semibold">Connected now</h3>
              <ul className="divide-y divide-line">
                {grants.map(({ client, granted_at }) => (
                  <li key={client.id} className="flex items-center justify-between gap-4 py-3">
                    <div><p className="font-medium">{client.name}</p><p className="text-sm text-muted">Since {formatDate(granted_at.slice(0, 10))}</p></div>
                    <form action={revokeAgentAction}><input type="hidden" name="client_id" value={client.id} /><button className="btn">Disconnect</button></form>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Block>

        <Block id="password" title="Account">
          <div className="flex items-center justify-between gap-4"><p className="min-w-0 truncate">{user.email}</p><form action={signOut}><button className="btn">Log out</button></form></div>
          <p className="text-pretty text-muted">Log in with an email you&apos;ll keep after graduation. You can list your school email on your page with Edit profile.</p>
          <EmailForm />
          <PasswordForm />
        </Block>

        <Block title="Your data">
          <p className="text-muted">Take everything you&apos;ve written with you as one JSON file.</p>
          <a className="btn w-fit" href="/api/export">Export my data</a>
          <div className="border-t border-line pt-4"><DeleteAccount email={user.email} /></div>
        </Block>
      </main>
    </>
  );
}
