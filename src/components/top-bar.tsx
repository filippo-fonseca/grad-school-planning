import type { ReactNode } from "react";
import { Logo } from "@/components/brand";

export function TopBar({ home = "/", children }: { home?: string; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo href={home} />
        <div className="flex items-center gap-2">{children}</div>
      </div>
    </div>
  );
}
