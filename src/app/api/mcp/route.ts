import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { INSTRUCTIONS, registerTools } from "@/lib/mcp";
import { createClient } from "@supabase/supabase-js";

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "gradfolio", version: "1.0.0" },
  instructions: INSTRUCTIONS,
});

const authenticated = withMcpAuth(
  handler,
  async (_request, token) => {
    if (!token) return undefined;
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    const { data } = await supabase.auth.getClaims(token);
    if (!data || data.claims.role !== "authenticated") return undefined;
    // The signature alone stays valid for up to an hour. Asking the server too
    // means "Disconnect" in Settings takes effect right away.
    const { error } = await supabase.auth.getUser(token);
    if (error) return undefined;
    return {
      token,
      clientId: String(data.claims.client_id ?? "gradfolio"),
      scopes: [],
      expiresAt: data.claims.exp,
      extra: { userId: data.claims.sub },
    };
  },
  { required: true, resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp" },
);

export { authenticated as GET, authenticated as POST, authenticated as DELETE };
