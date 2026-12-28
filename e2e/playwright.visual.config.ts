import { defineConfig, devices } from "@playwright/test";

/**
 * Regresión visual: compara capturas de cada pantalla (escritorio, tablet y
 * móvil) contra las de referencia guardadas en el repo. Levanta su propia API
 * (3102, base `visual.db` recreada en cada corrida) y web (5176), con la demo
 * sembrada en un "hoy" FIJO (`SEED_TODAY`) y el reloj del navegador congelado en
 * ese mismo día: las capturas no dependen de la fecha en que se corren.
 *
 * Las referencias dependen del sistema (fuentes, render): se generan y comparan
 * en Linux con Chromium (`*-chromium-linux.png`).
 *
 *   pnpm test:visual          compara
 *   pnpm test:visual:update   regenera las referencias (tras un cambio de diseño querido)
 */
export const FIXED_TODAY = "2027-03-15"; // lunes
const API_PORT = 3102;
const WEB_PORT = 5176;

export default defineConfig({
  testDir: "./visual",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}-{projectName}-{platform}{ext}",
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // tolera diferencias de antialiasing; un cambio de diseño real las supera
      maxDiffPixelRatio: 0.01,
    },
  },
  use: { baseURL: `http://localhost:${WEB_PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node -e \"for (const f of ['visual.db','visual.db-wal','visual.db-shm']) require('node:fs').rmSync('../apps/api/data/'+f,{force:true})\" && pnpm --filter @belleza-clara/api dev:no-watch",
      url: `http://localhost:${API_PORT}/api/health`,
      env: { PORT: String(API_PORT), DB_FILE: "visual.db", SEED_TODAY: FIXED_TODAY },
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
