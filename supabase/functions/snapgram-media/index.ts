// Authenticated streaming. Never send the storage credential or a reusable URL to the viewer.
const origin = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const service = {
  apikey: key,
  Authorization: "Bearer " + key,
  "Content-Type": "application/json",
};
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
Deno.serve(async (request) => {
  const stop = (status: number) => new Response(null, { status, headers });
  if (request.method === "OPTIONS") return stop(204);
  if (request.method !== "POST") return stop(405);
  try {
    const hook = Deno.env.get("SNAPGRAM_HOOK");
    if (hook && request.headers.get("x-snapgram-hook") === hook) {
      const { cleanup } = await request.json();
      if (
        !Array.isArray(cleanup) ||
        cleanup.length > 500 ||
        !cleanup.every((path) =>
          /^[a-f0-9-]{36}\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(path),
        )
      )
        return stop(400);
      const res = await fetch(origin + "/storage/v1/object/chat-media", {
        method: "DELETE",
        headers: service,
        body: JSON.stringify({ prefixes: cleanup }),
        redirect: "error",
      });
      await res.body?.cancel();
      return stop(res.ok ? 204 : 502);
    }
    const token = request.headers.get("Authorization");
    if (!token?.startsWith("Bearer ")) return stop(401);
    const auth = await fetch(origin + "/auth/v1/user", {
      headers: { apikey: key, Authorization: token },
      redirect: "error",
    });
    if (!auth.ok) return stop(401);
    const { id: viewer } = await auth.json();
    const { target } = await request.json();
    if (!viewer || !Number.isSafeInteger(target) || target < 1)
      return stop(400);
    const claim = await fetch(origin + "/rest/v1/rpc/claim_media", {
      method: "POST",
      headers: service,
      body: JSON.stringify({ target, viewer }),
      redirect: "error",
    });
    if (!claim.ok) return stop(502);
    const path = await claim.json();
    if (!path) return stop(410);
    const file = await fetch(
      origin + "/storage/v1/object/authenticated/chat-media/" + path,
      { headers: service, redirect: "error" },
    );
    if (!file.ok) return stop(404);
    return new Response(file.body, {
      headers: {
        ...headers,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": "attachment",
      },
    });
  } catch {
    return stop(400);
  }
});
