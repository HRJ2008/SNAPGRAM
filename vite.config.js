import { defineConfig } from "vite";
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
});
