import { createClient } from "@supabase/supabase-js";
import { publicConfig } from "./supabase-config.js";
import { isAndroid } from "./platform.js";
const { url, key } = publicConfig({
  VITE_SUPABASE_URL: import.meta.env?.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY,
});
function connect() {
  if (!url || !key) return null;
  try {
    return createClient(
      url,
      key,
      isAndroid
        ? {
            auth: { detectSessionInUrl: false },
          }
        : undefined,
    );
  } catch {
    return null;
  }
}
export const db = connect();
export const partialConfig = !db;
export async function googleEnabled() {
  const response = await fetch(new URL("/auth/v1/settings", url), {
    headers: { apikey: key },
  });
  if (!response.ok) throw new Error("Could not check sign-in settings.");
  return (await response.json()).external?.google === true;
}
export async function query(request) {
  const { data, error } = await request;
  if (error) throw error;
  return data;
}
