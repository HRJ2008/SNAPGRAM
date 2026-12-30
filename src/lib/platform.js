import { Capacitor } from "@capacitor/core";

// A missing bridge must never send an installed Android user to web OAuth.
export const isAndroid =
  import.meta.env?.MODE === "android" || Capacitor.getPlatform() === "android";
