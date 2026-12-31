import express from "express";
import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";
const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  });
  next();
});
const counts = {
  requests: 0,
  errors: 0,
  slow: 0,
  client: { script: 0, promise: 0, chunk: 0 },
};
app.use((req, res, next) => {
  const start = performance.now();
  res.on("finish", () => {
    counts.requests++;
    if (res.statusCode >= 500) counts.errors++;
    if (performance.now() - start > 1500) counts.slow++;
  });
  next();
});
app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, uptime: Math.floor(process.uptime()) });
});
// Accept only fixed counters. Never collect URLs, session IDs, stacks or message bodies.
app.post("/api/telemetry/:kind", (req, res) => {
  const kind = req.params.kind;
  if (!Object.hasOwn(counts.client, kind)) return res.sendStatus(400);
  counts.client[kind]++;
  res.sendStatus(204);
});
setInterval(() => {
  if (counts.requests)
    console.log(
      JSON.stringify({
        event: "web_health",
        rss: process.memoryUsage().rss,
        ...counts,
      }),
    );
  counts.requests = counts.errors = counts.slow = 0;
  for (const key of Object.keys(counts.client)) counts.client[key] = 0;
}, 60000).unref();
// Optional coturn REST credentials. The shared secret never enters the bundle.
app.post("/api/calls/ice", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const {
    TURN_URLS,
    TURN_SECRET,
    VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY,
  } = process.env;
  if (!TURN_URLS || !TURN_SECRET) return res.json({ iceServers: [] });
  const authorization = req.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return res.sendStatus(401);
  try {
    const auth = await fetch(new URL("/auth/v1/user", VITE_SUPABASE_URL), {
      headers: { authorization, apikey: VITE_SUPABASE_PUBLISHABLE_KEY },
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!auth.ok) return res.sendStatus(401);
    const { id } = await auth.json();
    if (!id) return res.sendStatus(401);
    const username = Math.floor(Date.now() / 1000 + 3600) + ":" + id;
    const credential = createHmac("sha1", TURN_SECRET)
      .update(username)
      .digest("base64");
    const urls = TURN_URLS.split(",")
      .map((value) => value.trim())
      .filter((value) => /^turns?:/.test(value));
    res.json({ iceServers: [{ urls, username, credential }] });
  } catch {
    res.sendStatus(503);
  }
});
app.get(["/download", "/downloads"], (_req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(
    fileURLToPath(new URL("./dist/download/index.html", import.meta.url)),
  );
});
app.use(
  express.static(fileURLToPath(new URL("./dist/", import.meta.url)), {
    setHeaders(res, path) {
      if (path.endsWith(".html") || path.endsWith("sw.js"))
        res.set("Cache-Control", "no-cache");
      else if (/[\\/]assets[\\/].+-[a-zA-Z0-9_-]{8,}\.\w+$/.test(path)) {
        res.set(
          "Cache-Control",
          "public, max-age=31536000, s-maxage=31536000, immutable",
        );
        res.set("CDN-Cache-Control", "public, max-age=31536000");
      } else
        res.set(
          "Cache-Control",
          "public, max-age=3600, stale-while-revalidate=86400",
        );
    },
  }),
);
app.use((err, _req, res, next) => {
  console.error(
    JSON.stringify({
      event: "http_error",
      kind: err.name,
      status: err.status || 500,
    }),
  );
  if (res.headersSent) return next(err);
  res.sendStatus(err.status >= 400 && err.status < 600 ? err.status : 500);
});
const port = Number(process.env.PORT || 4173);
app.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("Snapgram listening on port " + port),
);
