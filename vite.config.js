import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { publicConfig } from "./src/lib/supabase-config.js";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "check-supabase-config",
      apply: "build",
      configResolved({ env }) {
        const { invalid } = publicConfig(env);
        if (invalid.length)
          throw new Error(
            `Missing or invalid public Supabase settings (${invalid.join(", ")}). Set them in the build environment and rebuild.`,
          );
      },
    },
  ],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        download: fileURLToPath(
          new URL("./download/index.html", import.meta.url),
        ),
      },
    },
  },
});
