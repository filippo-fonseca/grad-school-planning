// NEXT_PUBLIC_ variables are inlined at build time, so each must be read by its
// full name rather than looked up dynamically.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const AUTH_PROVIDERS = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
  .split(",")
  .map((name) => name.trim())
  .filter((name): name is "github" | "google" => name === "github" || name === "google");
