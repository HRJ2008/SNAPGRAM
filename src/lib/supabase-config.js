// Both the Vite build and the client use the same public settings.
export function publicConfig(env = {}) {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  const invalid = [];
  if (!isProjectUrl(url)) invalid.push("VITE_SUPABASE_URL");
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? ""))
    invalid.push("VITE_SUPABASE_PUBLISHABLE_KEY");
  return invalid.length ? { invalid } : { url, key, invalid };
}

function isProjectUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.origin === value &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
    );
  } catch {
    return false;
  }
}
