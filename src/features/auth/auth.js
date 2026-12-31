import { db, query } from "../../lib/supabase";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { initializeNativeAuth, nativeRedirectUrl } from "./nativeAuth";
import { isAndroid } from "../../lib/platform";
import { signInWithAndroidGoogle } from "./androidAuth";

export function signInWithGoogle() {
  if (isAndroid) return signInWithAndroidGoogle(db.auth);
  if (Capacitor.isNativePlatform()) return signInWithGoogleNative();
  return query(
    db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    }),
  );
}

async function signInWithGoogleNative() {
  await initializeNativeAuth();
  const { url } = await query(
    db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: nativeRedirectUrl,
        skipBrowserRedirect: true,
      },
    }),
  );
  if (!url) throw new Error("Supabase did not return the Google sign-in URL.");
  await Browser.open({ url });
}

export function requestEmailCode(email) {
  const submit = async () => {
    const now = Date.now();
    let times = [];
    const name = "snapgram:otp-times";
    try {
      times = JSON.parse(localStorage.getItem(name) || "[]").filter(
        (n) => n > now - 600000 && n <= now,
      );
    } catch {
      times = [];
    }
    if (times.length >= 5 || times.at(-1) > now - 10000)
      throw Object.assign(Error("Slow down"), { status: 429 });
    try {
      localStorage.setItem(name, JSON.stringify([...times, now]));
    } catch {}
    return query(
      db.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }),
    );
  };
  return navigator.locks
    ? navigator.locks.request("snapgram-otp", submit)
    : submit();
}
export async function verifyEmailCode(email, token) {
  const data = await query(db.auth.verifyOtp({ email, token, type: "email" }));
  if (!data?.session?.user) throw new Error("Missing Supabase session");
  // The existing onAuthStateChange subscription opens the inbox.
  return data.session;
}
