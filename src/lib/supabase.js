import { createClient } from "@supabase/supabase-js";
const url = import.meta.env?.VITE_SUPABASE_URL?.trim();
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
function connect() {
  if (!url || !key) return null;
  try {
    return createClient(url, key);
  } catch {
    return null;
  }
}
export const db = connect();
export const partialConfig = Boolean(url || key) && !db;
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
