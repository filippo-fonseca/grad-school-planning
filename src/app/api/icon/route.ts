import type { NextRequest } from "next/server";
import { schoolDomain } from "@/lib/schools";

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const noIcon = () => new Response("No icon", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });

/**
 * Fetches a site's favicon on the visitor's behalf, so the icon service never
 * learns who is interested in which lab. It answers 404 when a site has no
 * icon, and the page then shows initials. Takes a domain or a school's name.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const school = params.get("school");
  const domain = school ? schoolDomain(school) : params.get("domain")?.toLowerCase();
  if (school && !domain) return noIcon();
  if (!domain || !DOMAIN.test(domain)) return new Response("Invalid domain", { status: 400 });
  try {
    const icon = await fetch(`https://www.google.com/s2/favicons?sz=128&domain=${domain}`, { signal: AbortSignal.timeout(5000) });
    const type = icon.headers.get("content-type") ?? "";
    if (!icon.ok || !/^image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon)/.test(type)) throw new Error("No icon");
    return new Response(await icon.arrayBuffer(), {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800, s-maxage=2592000" },
    });
  } catch {
    return noIcon();
  }
}
