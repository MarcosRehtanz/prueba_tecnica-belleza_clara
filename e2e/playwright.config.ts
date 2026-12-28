import { defineConfig, devices } from "@playwright/test";

/**
 * E2E del flujo principal [8]. `pnpm test:e2e` desde la raíz levanta SOLO la API:
 * el cliente llama a la API directamente (baseURL), así se evita el doble salto
 * de puertos y que un proxy mal calibrado contamine los resultados.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1, // store JSON compartido: las escrituras no deben pisarse entre tests
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:5173", // vite dev: proxyea /api a la API como en uso real [8]
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --filter @belleza-clara/api dev:no-watch",
      url: "http://localhost:3001/api/health",
      reuseExistingServer: true,
      stdout: "ignore",
    },
    {
      command: "pnpm --filter @belleza-clara/web exec vite --port 5173 --strictPort",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      stdout: "ignore",
    },
  ],
});
