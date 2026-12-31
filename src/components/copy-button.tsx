"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ value, name, text: idle = "Copy", className = "" }: { value: string; name?: string; text?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    setState(await navigator.clipboard.writeText(value).then(() => "copied" as const, () => "failed" as const));
    setTimeout(() => setState("idle"), 2000);
  };
  const text = { idle, copied: "Copied", failed: "Couldn't copy" }[state];
  return (
    <button type="button" className={`btn ${className}`} onClick={copy} aria-label={name && `${text} ${name}`}>
      {state === "copied" ? <Check className="size-4" /> : <Copy className="size-4" />}<span aria-live="polite">{text}</span>
    </button>
  );
}
