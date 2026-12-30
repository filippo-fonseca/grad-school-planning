/** Where to go after signing in. Anything that could leave this site is ignored. */
export function safeNext(next: string | null | undefined) {
  if (!next?.startsWith("/")) return "/profile";
  const base = "http://localhost";
  const url = URL.parse(next, base);
  return url && url.origin === base ? url.pathname + url.search : "/profile";
}
