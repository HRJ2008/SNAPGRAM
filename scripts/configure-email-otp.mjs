// Run locally with a Supabase Management API token, never in the browser.
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const token = process.env.SUPABASE_ACCESS_TOKEN;
const project = new URL(process.env.VITE_SUPABASE_URL).hostname.split(".")[0];
if (!token || !/^[a-z0-9]{20}$/.test(project)) {
  throw new Error("Set SUPABASE_ACCESS_TOKEN and VITE_SUPABASE_URL locally.");
}
const endpoint =
  "https://api.supabase.com/v1/projects/" + project + "/config/auth";
const template =
  '<main style="font-family:Arial,sans-serif;color:#122d29"><h2>Snapgram</h2><p>Enter this code in Snapgram to sign in.</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px;color:#00734f">{{ .Token }}</p><p>Never share this code. If you did not request it, ignore this email.</p></main>';
const settings = {
  external_email_enabled: true,
  mailer_autoconfirm: false,
  mailer_otp_length: 6,
  mailer_templates_confirmation_content: template,
  mailer_templates_magic_link_content: template,
  mailer_subjects_confirmation: "Your Snapgram verification code",
  mailer_subjects_magic_link: "Your Snapgram sign-in code",
};
async function config(update) {
  const res = await fetch(endpoint, {
    method: update ? "PATCH" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: update ? JSON.stringify(update) : undefined,
    redirect: "error",
  });
  if (!res.ok)
    throw new Error(
      "Supabase Auth settings request failed (" + res.status + ")",
    );
  return res.json();
}
const before = await config();
const changes = Object.fromEntries(
  Object.entries(settings).filter(([key, value]) => before[key] !== value),
);
console.log(
  "Project",
  project,
  "OTP settings needing updates",
  Object.keys(changes),
);
if (process.argv.includes("--apply") && Object.keys(changes).length)
  await config(changes);
const current = await config();
const verified = Object.entries(settings).every(
  ([key, value]) => current[key] === value,
);
console.log({
  verified,
  customSMTP: !!current.smtp_host,
  google: !!current.external_google_enabled,
});
if (!verified) process.exitCode = 1;
