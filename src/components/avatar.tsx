"use client";

import { useState } from "react";
import { initials } from "@/components/site-icon";

/** A person's photo: the uploaded one, or else the linked one, or else initials. */
export function Avatar({ name, path, url }: { name: string; path: string | null; url: string | null }) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = [path && `/api/files/${path}`, url].find((entry) => entry && !failed.includes(entry));
  const fail = () => source && setFailed((list) => (list.includes(source) ? list : [...list, source]));
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-accent/12 font-display text-sm font-semibold text-accent">
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file or any website's image
        <img
          key={source} src={source} alt="" referrerPolicy="no-referrer" className="size-full object-cover" onError={fail}
          // A photo that failed before hydration never fires onError.
          ref={(image) => { if (image?.complete && image.naturalWidth === 0) fail(); }}
        />
      ) : initials(name.replace(/^((dr|prof|professor|mr|mrs|ms|mx)\.?\s+)+/i, "")).slice(0, 2)}
    </span>
  );
}
