import { toIcs } from "@/lib/dates";
import { loadFolio } from "@/lib/store";
import { createClient, getUser } from "@/lib/supabase/server";

export async function GET() {
  if (!(await getUser())) return new Response("Log in first", { status: 401 });
  const { labs } = await loadFolio(await createClient());
  return new Response(toIcs(labs, new Date()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="grad-school-deadlines.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
