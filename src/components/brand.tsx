import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element -- a static SVG needs no optimizing */}
      <img src="/icon.svg" alt="" width={26} height={26} />
      Gradfolio
    </Link>
  );
}

// lucide no longer ships brand marks, so these two are drawn here.
export const GithubMark = ({ className = "size-4" }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.200.820a7.600 7.600 0 0 1 4 0c1.53-1.04 2.200-.82 2.200-.82.44 1.100.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.200 0 .21.15.46.55.380A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
);

export const LinkedinMark = ({ className = "size-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
    <path d="M20.45 20.450h-3.560v-5.570c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.940v5.670H9.350V9h3.410v1.560h.050c.48-.9 1.64-1.85 3.37-1.85 3.600 0 4.27 2.37 4.27 5.460v6.280ZM5.34 7.430a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.130Zm1.78 13.020H3.560V9h3.560v11.450ZM22.22 0H1.770C.79 0 0 .77 0 1.730v20.540C0 23.23.79 24 1.77 24h20.450c.98 0 1.78-.77 1.78-1.730V1.730C24 .77 23.200 0 22.22 0Z" />
  </svg>
);

/** A contour map, drawn differently for every seed. */
export function Contours({ seed, className }: { seed: string; className?: string }) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619) >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;

  const peaks = [0.16, 0.52, 0.86].map((x) => ({
    x: 1200 * (x + (random() - 0.5) * 0.12), y: 40 + random() * 180,
    waves: [2, 3, 5].map((n) => ({ n, size: (random() * 0.34) / n, shift: random() * 6.28 })),
  }));
  const ring = ({ x, y, waves }: (typeof peaks)[number], radius: number) =>
    Array.from({ length: 73 }, (_, i) => {
      const angle = (i / 72) * Math.PI * 2;
      const r = radius * waves.reduce((sum, wave) => sum + wave.size * Math.sin(wave.n * angle + wave.shift), 1);
      return `${i ? "L" : "M"}${(x + r * 1.35 * Math.cos(angle)).toFixed(1)} ${(y + r * Math.sin(angle)).toFixed(1)}`;
    }).join("");

  return (
    <svg viewBox="0 0 1200 260" preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
        {peaks.map((peak, p) =>
          Array.from({ length: 9 }, (_, i) => <path key={`${p}-${i}`} d={ring(peak, 14 + i * 19)} opacity={0.75 - i * 0.075} />),
        )}
      </g>
    </svg>
  );
}
