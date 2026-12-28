import type { Page } from "@playwright/test";

/** API directa para preparar/asertar datos (mismo origen que la UI). */
export const api = (path: string) => `http://localhost:3001${path}`;

/** Abre la agenda (SPA vía vite dev con proxy /api, igual que un usuario). */
export async function openAgenda(page: Page, search = "") {
  await page.goto(`/agenda${search}`);
  await page.waitForSelector("main");
}

/** Espera a que NO haya carga en curso: ni skeleton (aria-busy), ni region
 *  "Listado de citas" en loading. Las vistas calendario usan su propia clase
 *  isToday (no aria-busy), por eso no alcanza con querySelector genérico. */
export async function waitForLoaded(page: Page) {
  await page.waitForFunction(() => {
    const busy = document.querySelector('[role="status"][aria-busy="true"]');
    if (busy) return false;
    const section = document.querySelector('section[aria-label="Listado de citas"]');
    return !(section && section.getAttribute("aria-busy") === "true");
  }, null, { timeout: 15_000 });
}
