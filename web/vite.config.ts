import { defineConfig } from "vite";

// Keep the geometry utilities used by the dashboard independent of the WebGL renderer.
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith("/three/build/three.core.js")) return "geometry";
          if (id.endsWith("/three/build/three.module.js")) return "renderer";
        },
      },
    },
  },
});
