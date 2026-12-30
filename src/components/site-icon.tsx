"use client";

import { useState } from "react";

/** A site's favicon, or its initials when there isn't one. */
export function SiteIcon({ domain, fallback, color, className = "size-11" }: { domain: string | null; fallback: string; color?: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const showIcon = domain && failed !== domain;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line font-display text-xs font-semibold ${className}`}
      style={showIcon ? { background: "#fff" } : color ? { background: color, color: "#fff", borderColor: "transparent" } : { background: "var(--sunken)" }}
    >
      {showIcon ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny icons from our own proxy
        <img
          src={`/api/icon?domain=${encodeURIComponent(domain)}`} alt="" className="size-3/5 object-contain"
          onError={() => setFailed(domain)}
          // An icon that failed before hydration never fires onError.
          ref={(image) => { if (image?.complete && image.naturalWidth === 0) setFailed(domain); }}
        />
      ) : fallback}
    </span>
  );
}

export const initials = (name: string) =>
  name.split(/\s+/).filter((word) => /^[\p{Lu}\d]/u.test(word)).map((word) => [...word][0]).slice(0, 3).join("") || [...name.trim()].slice(0, 2).join("").toUpperCase();
