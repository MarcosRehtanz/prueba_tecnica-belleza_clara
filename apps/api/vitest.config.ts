import { defineConfig } from "vitest/config";

// Solo los tests de src/: una build previa en dist/ no debe correrse dos veces.
export default defineConfig({
  test: { include: ["src/**/*.test.ts"] },
});
