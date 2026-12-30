import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from "mcp-handler";
import { SUPABASE_URL } from "@/lib/env";

/** Tells MCP clients that Supabase Auth is where users log in (RFC 9728). */
export const GET = protectedResourceHandler({ authServerUrls: [`${SUPABASE_URL}/auth/v1`] });
export const OPTIONS = metadataCorsOptionsRequestHandler();
