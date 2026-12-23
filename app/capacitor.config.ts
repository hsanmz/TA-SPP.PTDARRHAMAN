import type { CapacitorConfig } from "@capacitor/cli";

const APP_URL = (
  process.env.CAPACITOR_APP_URL?.trim() || "https://payptd.hugoedmoundo.workers.dev"
).replace(/\/+$/, "");

const config: CapacitorConfig = {
  appId: "id.sch.ptdarrahman.payptd",
  appName: "PayPTD",
  webDir: "public",
  appendUserAgent: "PayPTD-Mobile",
  server: {
    url: `${APP_URL}/?app=1`,
    cleartext: APP_URL.startsWith("http://"),
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#F7F5F0",
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // Insets are handled natively in MainActivity.java so every route (Admin,
      // Superadmin, Parent) stays clear of the status/navigation bars across all WebViews.
      insetsHandling: "disable",
      style: "LIGHT",
    },
  },
};

export default config;
