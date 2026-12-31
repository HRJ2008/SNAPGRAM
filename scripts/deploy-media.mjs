// Requires the configured project and the same hook used by deploy-notifications.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const origin = process.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const ref = origin?.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1];
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) throw Error("Missing project configuration");
const name = "snapgram-media";
const form = new FormData();
// The function checks the user with Auth or verifies the internal cleanup hook.
form.append(
  "metadata",
  JSON.stringify({ name, entrypoint_path: "index.ts", verify_jwt: false }),
);
const source = await readFile("supabase/functions/" + name + "/index.ts");
form.append(
  "file",
  new Blob([source], { type: "application/typescript" }),
  "index.ts",
);
const response = await fetch(
  "https://api.supabase.com/v1/projects/" +
    ref +
    "/functions/deploy?slug=" +
    name,
  {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  },
);
if (!response.ok) throw Error("Deployment failed (" + response.status + ")");
const deployment = await response.json();
console.log(name, deployment.status, deployment.version);
for (let n = 0; n < 8; n++) {
  const res = await fetch(origin + "/functions/v1/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    redirect: "error",
  });
  if (
    res.status === 401 &&
    res.headers.get("cache-control")?.includes("no-store")
  ) {
    console.log("Anonymous request denied by the media handler");
    process.exit(0);
  }
  console.log("Waiting for Edge Function", res.status);
  await new Promise((resolve) => setTimeout(resolve, 2500));
}
throw Error("Check media deployment");
