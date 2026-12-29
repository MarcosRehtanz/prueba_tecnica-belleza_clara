import { defineConfig, devices } from "@playwright/test";

/**
 * Manual del sistema en PDF (`pnpm docs:manual`). No son pruebas: la primera
 * etapa recorre la app y saca las capturas; la segunda arma el PDF
 * (`apps/web/public/manual/ciruela-manual.pdf`) y la tabla de páginas que usa la
 * app para abrir cada sección (`apps/web/src/manual/paginas.ts`).
 *
 * Levanta su propia API (3103, base `manual.db` recreada en cada corrida) y web
 * (5177), con la demo sembrada en el mismo "hoy" fijo que la regresión visual:
 * el manual sale igual sin importar el día en que se genere.
 */
export const FIXED_TODAY = "2027-03-15"; // lunes
const API_PORT = 3103;
const WEB_PORT = 5177;
export const API = `http://localhost:${API_PORT}`;

export default defineConfig({
  testDir: "./manual",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 240_000,
  use: { baseURL: `http://localhost:${WEB_PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node -e \"for (const f of ['manual.db','manual.db-wal','manual.db-shm']) require('node:fs').rmSync('../apps/api/data/'+f,{force:true})\" && pnpm --filter @belleza-clara/api dev:no-watch",
      url: `http://localhost:${API_PORT}/api/health`,
      env: { PORT: String(API_PORT), DB_FILE: "manual.db", SEED_TODAY: FIXED_TODAY },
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
