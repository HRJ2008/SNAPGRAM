import { createClient } from "npm:@supabase/supabase-js@2.121.0";
const origin = Deno.env.get("SUPABASE_URL")!;
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const respond = (status: number) => new Response(null, { status, headers });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return respond(204);
  if (request.method !== "POST") return respond(405);
  const token = request.headers.get("authorization");
  if (!token?.startsWith("Bearer ")) return respond(401);
  try {
    if ((await request.json()).confirm !== "DELETE") return respond(400);
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(
      origin,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      opts,
    );
    const {
      data: { user },
      error,
    } = await admin.auth.getUser(token.slice(7));
    if (error || !user) return respond(401);
    const me = createClient(origin, Deno.env.get("SUPABASE_ANON_KEY")!, {
      ...opts,
      global: { headers: { Authorization: token } },
    });
    const { data: sessions } = await me.rpc("my_sessions");
    if (
      !sessions?.some(
        (s: { current_device: boolean; started: string }) =>
          s.current_device && Date.parse(s.started) > Date.now() - 300000,
      )
    )
      return respond(403);
    const files = admin.storage.from("chat-media");
    for (let i = 0; i < 100; i++) {
      const { data: folders, error } = await files.list(user.id, {
        limit: 100,
      });
      if (error) return respond(502);
      if (!folders.length) break;
      const prefix = user.id + "/" + folders[0].name;
      const list = await files.list(prefix, { limit: 500 });
      if (list.error || !list.data.length) return respond(502);
      const names = list.data.map((f) => prefix + "/" + f.name);
      if ((await files.remove(names)).error) return respond(502);
    }
    const result = await admin.auth.admin.deleteUser(user.id);
    return respond(result.error ? 502 : 200);
  } catch {
    return respond(500);
  }
});
