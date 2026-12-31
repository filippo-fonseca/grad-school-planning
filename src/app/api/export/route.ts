import { loadChances } from "@/lib/chances-store";
import { createClient, getUser } from "@/lib/supabase/server";

export async function GET() {
  if (!(await getUser())) return new Response("Log in first", { status: 401 });
  const { folio, chances } = await loadChances(await createClient());
  const { programs, sessions } = chances;
  return Response.json({ ...folio, chances: { programs, sessions } }, {
    headers: { "Content-Disposition": 'attachment; filename="gradfolio.json"', "Cache-Control": "private, no-store" },
  });
}
