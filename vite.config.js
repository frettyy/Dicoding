import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  root: "src",
  build: {
    outDir: "../dist",
  },
  server: {
    // Proxy `/api` calls during dev to the local Flask backend running on 5000
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
        secure: false,
      },
    },
  },
  plugins: [
    VitePWA({
      // Use injectManifest so we can provide a custom service worker implementation
      // (we already have `src/sw.js` with push, caching and sync logic).
      strategies: "injectManifest",
      registerType: "autoUpdate",
      injectManifest: {
        // path to your custom SW source file (relative to project root)
        swSrc: "src/sw.js",
      },
      // output filename in the built app
      filename: "sw.js",
      includeAssets: ["favicon.png", "icons/*"],
      manifest: {
        name: "Starter Project",
        short_name: "StarterApp",
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#3b82f6",
        icons: [
          {
            src: "icons/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icons/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,ico,json}"],
      },
    }),
  ],
});
