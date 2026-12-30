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
  return query(
    db.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }),
  );
}
export async function verifyEmailCode(email, token) {
  const data = await query(db.auth.verifyOtp({ email, token, type: "email" }));
  if (!data?.session?.user) throw new Error("Missing Supabase session");
  // The existing onAuthStateChange subscription opens the inbox.
  return data.session;
}
