import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Connect an agent" };

async function decide(form: FormData) {
  "use server";
  const supabase = await createClient();
  const id = String(form.get("authorization_id"));
  const { data, error } = form.get("decision") === "approve"
    ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
  redirect(error ? "/oauth/consent" : data.redirect_url);
}

export default async function Consent({ searchParams }: PageProps<"/oauth/consent">) {
  const { authorization_id: id } = await searchParams;
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id ?? ""}`)}`);

  const { data } = typeof id === "string" && id
    ? await (await createClient()).auth.oauth.getAuthorizationDetails(id)
    : { data: null };
  // Already approved earlier: continue without asking again.
  if (data && !("authorization_id" in data)) redirect(data.redirect_url);

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="card w-full max-w-md p-7">
        <Logo href="/profile" />
        {data ? (
          <>
            <h1 className="mt-6 text-2xl font-semibold tracking-tight">Let {data.client.name} edit your page?</h1>
            <p className="mt-3 text-pretty text-muted">It will be able to read, add, change and delete anything on your page, planning notes included. It can&apos;t delete your account. You can disconnect it in Settings.</p>
            <dl className="mt-5 grid gap-2 rounded-xl bg-sunken p-4 text-sm">
              <div><dt className="text-muted">Your account</dt><dd className="font-medium wrap-anywhere">{user.email}</dd></div>
              <div><dt className="text-muted">Sends you back to</dt><dd className="font-medium wrap-anywhere">{data.redirect_uri}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-muted">Only continue if you started this yourself and recognize that address.</p>
            <form action={decide} className="mt-6 flex gap-2">
              <input type="hidden" name="authorization_id" value={data.authorization_id} />
              <button name="decision" value="deny" className="btn min-h-11 flex-1">Don&apos;t allow</button>
              <button name="decision" value="approve" className="btn btn-primary min-h-11 flex-1">Allow</button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-semibold tracking-tight">This request has expired</h1>
            <p className="mt-3 text-muted">Go back to your agent and connect again.</p>
            <Link className="btn mt-6" href="/profile">Open your page</Link>
          </>
        )}
      </div>
    </main>
  );
}
