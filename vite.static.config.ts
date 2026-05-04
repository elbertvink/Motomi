import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

/** Static files for https://birdseye.studio/tools/motomi/ — upload `dist-web/` contents into that folder. */
const BASE = "/tools/motomi/";

export default defineConfig({
  root: path.resolve(__dirname),
  base: BASE,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  define: {
    "import.meta.env.VITE_SPA": JSON.stringify("true"),
  },
  plugins: [
    tailwindcss(),
    tanstackRouter({
      target: "react",
      routesDirectory: path.resolve(__dirname, "src/routes"),
      generatedRouteTree: path.resolve(__dirname, "src/routeTree.gen.ts"),
      autoCodeSplitting: true,
    }),
    react(),
    tsconfigPaths(),
  ],
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
  },
});
