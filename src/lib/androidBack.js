import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { isAndroid } from "./platform";

// A menu or picker can be open above another screen. Only one layer handles Back.
const layers = new Map();
export function useAndroidBack(enabled, close, priority = 0) {
  useEffect(() => {
    if (!enabled || !isAndroid) return;
    layers.set(close, priority);
    return () => layers.delete(close);
  }, [enabled, close, priority]);
}

export function listenForBack() {
  if (!isAndroid || !Capacitor.isPluginAvailable("App")) return;
  const listener = App.addListener("backButton", () => {
    const dialog = Array.from(document.querySelectorAll("dialog[open]")).at(-1);
    if (dialog) {
      dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      return;
    }
    const top = [...layers].sort((a, b) => b[1] - a[1])[0];
    if (top) top[0]();
    else App.minimizeApp().catch(() => {});
  });
  return () => listener.then((handle) => handle.remove());
}
