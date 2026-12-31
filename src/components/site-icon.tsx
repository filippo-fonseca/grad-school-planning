"use client";

import { Landmark } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * A site's favicon, or else the logo of the named school, or else the fallback.
 * The server finds a school's website from its name.
 */
export function SiteIcon({ domain, school, fallback, color, className = "size-11" }: {
  domain?: string | null; school?: string; fallback: ReactNode; color?: string; className?: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = [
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
        // eslint-disable-next-line @next/next/no-img-element -- tiny icons from our own proxy
        <img
          key={source} src={source} alt="" className="size-2/3 object-contain" onError={fail}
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
