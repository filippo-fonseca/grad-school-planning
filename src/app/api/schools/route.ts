import type { NextRequest } from "next/server";
import { suggestSchools } from "@/lib/schools";

export function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 100) ?? "";
  return Response.json(suggestSchools(query), { headers: { "Cache-Control": "public, max-age=86400" } });
}
