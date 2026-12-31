import webpush from "npm:web-push@3.6.7";

Deno.serve(async (request) => {
  const secret = Deno.env.get("SNAPGRAM_HOOK");
  if (
    !secret ||
    request.method !== "POST" ||
    request.headers.get("x-snapgram-hook") !== secret
  )
    return new Response(null, { status: 403 });
  const { kind, devices } = await request.json();
  if (kind === "check")
    return Response.json({ ready: !!Deno.env.get("SNAPGRAM_VAPID_PRIVATE") });
  if (
    !["call", "message"].includes(kind) ||
    !Array.isArray(devices) ||
    devices.length > 256
  )
    return new Response(null, { status: 400 });
  const vapidDetails = {
    subject: "mailto:harshrajjha2008@gmail.com",
    publicKey: Deno.env.get("SNAPGRAM_VAPID_PUBLIC"),
    privateKey: Deno.env.get("SNAPGRAM_VAPID_PRIVATE"),
  };
  let sent = 0;
  const statuses = devices.map(() => 503);
  for (let i = 0; i < devices.length; i += 16) {
    await Promise.allSettled(
      devices.slice(i, i + 16).map(async (device, offset) => {
        const { endpoint, headers, body } = webpush.generateRequestDetails(
          device,
          JSON.stringify({ kind }),
          {
            TTL: kind === "call" ? 35 : 3600,
            urgency: kind === "call" ? "high" : "normal",
            vapidDetails,
          },
        );
        const response = await fetch(endpoint, {
          method: "POST",
          headers,
          body,
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        });
        await response.body?.cancel();
        statuses[i + offset] = response.status;
        if (response.ok) sent++;
      }),
    );
  }
  return Response.json({ sent, statuses });
});
