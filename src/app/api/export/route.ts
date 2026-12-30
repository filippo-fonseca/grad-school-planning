import { loadFolio } from "@/lib/store";
import { createClient, getUser } from "@/lib/supabase/server";

export async function GET() {
  if (!(await getUser())) return new Response("Log in first", { status: 401 });
  const folio = await loadFolio(await createClient());
  return Response.json(folio, {
    headers: { "Content-Disposition": 'attachment; filename="gradfolio.json"', "Cache-Control": "private, no-store" },
  });
}
