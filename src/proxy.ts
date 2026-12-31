import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

const PRIVATE = ["/profile", "/chances", "/settings", "/oauth"];

/** Keeps the session fresh and sends signed-out visitors to the login page. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  const { pathname, search } = request.nextUrl;
  const isPrivate = PRIVATE.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!data && isPrivate) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  // The MCP endpoint and discovery documents authenticate with bearer tokens, not cookies.
  matcher: ["/((?!_next/|api/mcp|api/icon|\\.well-known/|favicon|icon|.*\\.(?:svg|png|ico)$).*)"],
};
