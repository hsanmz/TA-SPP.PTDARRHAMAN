// TanStack Start + Nitro configuration
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

const mode = process.env["NODE_ENV"] === "production" ? "production" : "development";
const loaded = loadEnv(mode, process.cwd(), "");
for (const [key, value] of Object.entries(loaded)) {
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (SSR error wrapper).
    server: { entry: "server" },
  },
  vite: {
    server: {
      host: "0.0.0.0",
      port: Number(process.env["PORT"]) || 5173,
      watch: {
        ignored: [
          "**/node_modules/**",
          "**/android/**",
          "**/.output/**",
          "**/.wrangler/**",
          "**/data/**",
          "**/.git/**",
          "**/.tanstack/**",
        ],
      },
    },
  },
});
