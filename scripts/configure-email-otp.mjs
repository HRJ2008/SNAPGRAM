// Run locally with a Supabase Management API token, never in the browser.
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const token = process.env.SUPABASE_ACCESS_TOKEN;
const project = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(
  process.env.VITE_SUPABASE_URL,
)?.[1];
if (!token || !project) {
  throw new Error("Set SUPABASE_ACCESS_TOKEN and VITE_SUPABASE_URL locally.");
}
const endpoint =
  "https://api.supabase.com/v1/projects/" + project + "/config/auth";
const template =
  '<main style="font-family:Arial,sans-serif;color:#122d29"><h2>Snapgram</h2><p>Enter this code in Snapgram to sign in.</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px;color:#00734f">{{ .Token }}</p><p>Never share this code. If you did not request it, ignore this email.</p></main>';
// Keep existing OTP templates, subjects and SMTP credentials intact.
function requiredChanges(current) {
  const changes = {};
  if (!current.external_email_enabled) changes.external_email_enabled = true;
  if (current.mailer_autoconfirm) changes.mailer_autoconfirm = false;
  if (current.mailer_otp_length !== 6) changes.mailer_otp_length = 6;
  if (current.mailer_otp_exp !== 600) changes.mailer_otp_exp = 600;
  for (const kind of ["confirmation", "magic_link"]) {
    const field = "mailer_templates_" + kind + "_content";
    if (!/{{\s*\.Token\s*}}/.test(current[field] ?? "")) {
      changes[field] = template;
      changes["mailer_subjects_" + kind] = "Your Snapgram verification code";
    }
  }
  return changes;
}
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
if (process.argv.slice(2).some((flag) => flag !== "--apply"))
  throw new Error("Only --apply is supported. Manage SMTP in Supabase Auth.");
const before = await config();
const changes = requiredChanges(before);
console.log("OTP settings needing updates", Object.keys(changes));
const apply =
  process.argv.includes("--apply") && Object.keys(changes).length > 0;
if (apply) await config(changes);
const current = apply ? await config() : before;
const verified = Object.keys(requiredChanges(current)).length === 0;
console.log({
  verified,
  customSMTP: !!current.smtp_host,
  signupsEnabled: !current.disable_signup,
});
if (!verified) process.exitCode = 1;
