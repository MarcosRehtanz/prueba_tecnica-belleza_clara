import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// El plugin react es necesario para que @testing-library monte componentes TSX.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node", // por defecto; los archivos de hook usan @environment jsdom en su docblock
  },
});
