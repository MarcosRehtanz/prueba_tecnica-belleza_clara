import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Librerías en archivos propios: cambian poco, así que el navegador las
        // reutiliza de su caché entre versiones de la app (y ningún archivo
        // supera el límite de aviso de Vite).
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "vendor", test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // API_URL permite a los E2E apuntar a su propia API (puerto 3101).
      "/api": process.env.API_URL ?? "http://localhost:3001",
    },
  },
});
