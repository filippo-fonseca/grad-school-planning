"use client";

import { Landmark } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * The uploaded image, or else the site's favicon, or else the logo of the named school, or else the fallback.
 * The server finds a school's website from its name.
 */
export function SiteIcon({ path, domain, school, fallback, color, className = "size-11" }: {
  path?: unknown; domain?: string | null; school?: string; fallback: ReactNode; color?: string; className?: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const custom = typeof path === "string" && path ? `/api/files/${path}` : null;
  const source = [
    custom,
    domain && `/api/icon?domain=${encodeURIComponent(domain)}`,
    school?.trim() && `/api/icon?school=${encodeURIComponent(school.trim())}`,
  ].find((url) => url && !failed.includes(url));
  const fail = () => source && setFailed((list) => (list.includes(source) ? list : [...list, source]));

  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center overflow-hidden rounded-[24%] border border-line font-display text-xs font-semibold ${className}`}
      style={source ? { background: "#fff" } : color ? { background: color, color: "#fff", borderColor: "transparent" } : { background: "var(--sunken)" }}
    >
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny icons from our own proxy, or a private file
        <img
          key={source} src={source} alt="" className={`object-contain ${source === custom ? "size-full" : "size-2/3"}`} onError={fail}
          // An icon that failed before hydration never fires onError.
          ref={(image) => { if (image?.complete && image.naturalWidth === 0) fail(); }}
        />
      ) : fallback}
    </span>
  );
}

/** Stands in for the logo of a school that has none. */
export const schoolMark = <Landmark className="size-1/2 text-muted" />;

export const initials = (name: string) =>
  name.split(/\s+/).filter((word) => /^[\p{Lu}\d]/u.test(word)).map((word) => [...word][0]).slice(0, 3).join("") || [...name.trim()].slice(0, 2).join("").toUpperCase();
