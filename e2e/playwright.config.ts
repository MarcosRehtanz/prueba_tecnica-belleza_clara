import { defineConfig, devices } from "@playwright/test";

/**
 * E2E del flujo principal [8]. `pnpm test:e2e` desde la raíz levanta una API y
 * una web PROPIAS en puertos aparte (3101/5174), con su propio archivo de datos
 * (base SQLite `apps/api/data/e2e.db`, recreada desde el seed en cada corrida). Así los
 * tests no ensucian la demo de `pnpm dev` (antes escribían en su db.json) y
 * siempre arrancan del mismo estado.
 */
const API_PORT = 3101;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1, // store JSON compartido: las escrituras no deben pisarse entre tests
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`, // vite dev: proxyea /api a la API de E2E como en uso real [8]
    trace: "retain-on-failure",
  },
  projects: [
    // `pnpm test:e2e`: los tests. Las capturas del manual van aparte (`pnpm docs:screenshots`).
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: /screenshots\.spec\.ts/ },
    { name: "docs", use: { ...devices["Desktop Chrome"] }, testMatch: /screenshots\.spec\.ts/ },
  ],
  webServer: [
    {
      // borra los datos de la corrida anterior: la API los vuelve a sembrar al arrancar
      command: "node -e \"for (const f of ['e2e.db','e2e.db-wal','e2e.db-shm']) require('node:fs').rmSync('../apps/api/data/'+f,{force:true})\" && pnpm --filter @belleza-clara/api dev:no-watch",
      url: `http://localhost:${API_PORT}/api/health`,
      env: { PORT: String(API_PORT), DB_FILE: "e2e.db" },
      reuseExistingServer: false,
      stdout: "ignore",
    },
    {
      command: `pnpm --filter @belleza-clara/web exec vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      env: { API_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: false,
      stdout: "ignore",
    },
  ],
});
