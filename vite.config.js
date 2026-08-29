import { defineConfig } from "vite";

export default defineConfig({
  publicDir: "resource",
  server: {
    host: "127.0.0.1",
    port: 8000,
    strictPort: false,
  },
  preview: {
    host: "127.0.0.1",
    port: 8000,
    strictPort: false,
  },
  build: {
    chunkSizeWarningLimit: 600,
    target: "es2022",
  },
  assetsInclude: ["**/*.glb", "**/*.gltf", "**/*.hdr", "**/*.ply"],
});
