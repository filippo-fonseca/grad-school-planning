import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createClient, getUser } from "@/lib/supabase/server";

/** Finishes email links and social logins, then continues to the page asked for. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const supabase = await createClient();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: params.get("type") as EmailOtpType })
      : { error: true };

  // Changing an email takes two links, and the first one arrives without a code.
  if (!code && !tokenHash && !params.has("error") && (await getUser())) redirect(safeNext(params.get("next")));

  redirect(error ? "/login?error=link" : safeNext(params.get("next")));
}
