import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  use: {
    baseURL: "http://127.0.0.1:4187",
    channel: process.env.BROWSER_CHANNEL || undefined,
    reducedMotion: "reduce",
  },
  webServer: {
    command:
      "npm run dev -- --host 127.0.0.1 --port 4187 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4187",
    env: {
      VITE_SUPABASE_URL: " ",
      VITE_SUPABASE_PUBLISHABLE_KEY: " ",
      VITE_SUPPORT_EMAIL: " ",
    },
  },
});
