import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/noto-sans-devanagari";
import "./styles.css";
import { isAndroid } from "./lib/platform";
if (isAndroid) {
  document.documentElement.classList.add("android");
  import("./features/android/android.css");
}

if (import.meta.env.PROD && location.protocol === "https:" && !isAndroid) {
  const last = {};
  function report(kind) {
    if (Date.now() - (last[kind] ?? 0) < 60000) return;
    last[kind] = Date.now();
    navigator.sendBeacon?.("/api/telemetry/" + kind);
  }
  window.addEventListener("error", () => report("script"));
  window.addEventListener("unhandledrejection", () => report("promise"));
  window.addEventListener("vite:preloadError", () => report("chunk"));
}
const isDownloadPage =
  !isAndroid && /^\/downloads?\/*$/.test(window.location.pathname);
const root = createRoot(document.getElementById("root"));

if (isDownloadPage) {
  import("./DownloadPage").then(({ default: DownloadPage }) =>
    root.render(<DownloadPage />),
  );
} else {
  import("./App").then(({ default: App }) => root.render(<App />));
}

if (!isAndroid && import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("Snapgram offline support could not be enabled:", error);
    });
  });
}
