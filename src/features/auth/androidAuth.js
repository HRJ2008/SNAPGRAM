import { registerPlugin } from "@capacitor/core";

const android = registerPlugin("SnapgramAndroid");

function hex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function signInWithAndroidGoogle(auth) {
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(nonce),
  );
  const { token } = await android.signIn({
    nonce: hex(new Uint8Array(digest)),
  });
  if (!token) throw new Error("No Google ID token");
  const { data, error } = await auth.signInWithIdToken({
    provider: "google",
    token,
    nonce,
  });
  if (error) throw error;
  if (!data?.session?.user) throw new Error("Missing Snapgram session");
  return data.session;
}
