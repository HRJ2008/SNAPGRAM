import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const origin = new URL(process.env.VITE_SUPABASE_URL).origin;
const ref = origin.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1];
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) throw Error("Missing project configuration");
for (const name of ["snapgram-account", "snapgram-notify"]) {
  const form = new FormData();
  form.append(
    "metadata",
    JSON.stringify({ name, entrypoint_path: "index.ts", verify_jwt: false }),
  );
  form.append(
    "file",
    new Blob([await readFile("supabase/functions/" + name + "/index.ts")], {
      type: "application/typescript",
    }),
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
    },
  );
  if (!response.ok)
    throw Error(
      name +
        " " +
        response.status +
        " " +
        (await response.text()).slice(0, 300),
    );
  const deployed = await response.json();
  console.log(name, deployed.status, deployed.version);
  const denied = await fetch(origin + "/functions/v1/" + name, {
    method: "POST",
    body: "{}",
    redirect: "error",
  });
  if (![401, 403].includes(denied.status))
    throw Error(name + " check " + denied.status);
  console.log("Anonymous request denied");
}
