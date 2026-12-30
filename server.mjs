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
// Optional coturn REST credentials. The shared secret never enters the bundle.
app.post("/api/calls/ice", async (req,res) => {
  res.set("Cache-Control","no-store");
  const { TURN_URLS, TURN_SECRET, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!TURN_URLS || !TURN_SECRET) return res.json({iceServers:[]});
  const authorization = req.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return res.sendStatus(401);
  try {
    const auth = await fetch(new URL("/auth/v1/user",VITE_SUPABASE_URL),{
      headers:{authorization,apikey:VITE_SUPABASE_PUBLISHABLE_KEY},
      redirect:"error", signal:AbortSignal.timeout(3000)
    });
    if (!auth.ok) return res.sendStatus(401);
    const {id} = await auth.json();
    if (!id) return res.sendStatus(401);
    const username = Math.floor(Date.now()/1000 + 3600) + ":" + id;
    const credential = createHmac("sha1",TURN_SECRET).update(username).digest("base64");
    const urls = TURN_URLS.split(",").map(value=>value.trim()).filter(value=>/^turns?:/.test(value));
    res.json({iceServers:[{ urls, username, credential }]});
  } catch {
    res.sendStatus(503);
  }
});
app.get(["/download", "/downloads"], (_req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(fileURLToPath(new URL("./dist/download/index.html", import.meta.url)));
});
app.use(
  express.static(fileURLToPath(new URL("./dist/", import.meta.url)), {
    setHeaders(res, path) {
      if (path.endsWith(".html")) res.set("Cache-Control", "no-cache");
    },
  }),
);
const port = Number(process.env.PORT || 4173);
app.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("Snapgram listening on port " + port),
);
