import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // API_URL permite a los E2E apuntar a su propia API (puerto 3101).
      "/api": process.env.API_URL ?? "http://localhost:3001",
    },
  },
});
