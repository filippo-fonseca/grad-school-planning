import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * A stable address for a private file. Each visit checks who is asking, then
 * redirects to a link that stops working after five minutes.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/files/[...path]">) {
  const { path } = await params;
  const download = request.nextUrl.searchParams.get("download");
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from("files")
    .createSignedUrl(path.map(decodeURIComponent).join("/"), 300, download === null ? undefined : { download: download || true });
  if (!data) return new NextResponse("File not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
