import type { CSSProperties } from "react";
import { ACCENTS } from "@/lib/schema";

/** Swatches for the presets. Their exact light and dark shades live in globals.css. */
export const SWATCHES: Record<(typeof ACCENTS)[number], string> = {
  evergreen: "#17694f", cobalt: "#2f4fc4", plum: "#83348a", rust: "#a8431c", ocean: "#0b6680", graphite: "#3d4a46",
};

/**
 * Attributes that color a page. A custom color keeps its hue but is darkened
 * for light mode and lightened for dark mode, so text on it stays readable
 * whatever someone picks.
 */
export function accentProps(accent: string): { "data-accent": string; style?: CSSProperties } {
  if (!accent.startsWith("#")) return { "data-accent": accent };
  const shade = (lightness: string) => `oklch(from ${accent} ${lightness} c h)`;
  return {
    "data-accent": "custom",
    style: { "--accent": `light-dark(${shade("min(l, 0.5)")}, ${shade("max(l, 0.8)")})` } as CSSProperties,
  };
}
