import { App as NativeApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor } from "@capacitor/core";
import { db } from "../../lib/supabase";
import { isAndroid } from "../../lib/platform";

export const nativeRedirectUrl = "com.hrj2008.snapgram://login-callback";

let setup;

function report(error) {
  const message =
    error instanceof Error ? error.message : "Could not finish Google sign-in.";
  window.dispatchEvent(
    new CustomEvent("snapgram:native-auth-error", { detail: message }),
  );
}

async function completeSignIn(url) {
  if (!url.startsWith(nativeRedirectUrl)) return;
  const callback = new URL(url);
  const description =
    callback.searchParams.get("error_description") ||
    callback.searchParams.get("error");
  if (description) throw new Error(description);

  const { error } = await db.auth.exchangeCodeForSession(url);
  if (error) throw error;
  try {
    await Browser.close();
  } catch (error) {
    console.warn("Could not close the OAuth browser:", error);
  }
}

export function initializeNativeAuth() {
  if (isAndroid || !Capacitor.isNativePlatform() || !db)
    return Promise.resolve();
  if (!setup) {
    setup = (async () => {
      await NativeApp.addListener("appUrlOpen", ({ url }) => {
        completeSignIn(url).catch(report);
      });
      const launch = await NativeApp.getLaunchUrl();
      if (launch?.url) await completeSignIn(launch.url);
    })();
  }
  return setup;
}
