import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "OptFree Authenticator",
        short_name: "OptFree",
        description: "End-to-end encrypted TOTP authenticator",
        theme_color: "#111514",
        background_color: "#f4f6f3",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[^/]+\/api\//,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  server: {
    https: {
      key: "../../certs/localhost.key",
      cert: "../../certs/localhost.crt",
    },
    proxy: {
      "/api": {
        target: "https://localhost:8921",
        secure: false,
      },
    },
  },
});
