import type { Page } from "@playwright/test";

/** API de E2E directa para preparar/asertar datos (puerto propio, ver playwright.config). */
export const api = (path: string) => `http://localhost:3101${path}`;

/** Año siguiente: las citas de prueba siempre quedan en el futuro (la API rechaza el pasado). */
export const NEXT_YEAR = new Date().getFullYear() + 1;

/** Hoy en la zona del estudio (`AAAA-MM-DD`). */
export const studioDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

let lateMinute = 40;
/**
 * Fecha y hora de HOY a última hora: todavía no pasó (se puede crear) y es de
 * hoy (se puede completar; las futuras no). Cada llamada usa otro minuto.
 */
export function lateToday(): { date: string; time: string; dateTime: string } {
  const time = `23:${String(lateMinute++ % 60).padStart(2, "0")}`;
  const date = studioDay();
  return { date, time, dateTime: `${date}T${time}` };
}

/** `MM-DD` del año que viene → `AAAA-MM-DD`. */
export const futureDay = (monthDay: string) => `${NEXT_YEAR}-${monthDay}`;

/** Teléfono único por corrida (el teléfono identifica a la clienta: no se puede repetir con otro nombre). */
export function uniquePhone(): string {
  const digits = String(Date.now()).slice(-8) + String(Math.floor(Math.random() * 90) + 10);
  return `+54 11 ${digits.slice(0, 4)}-${digits.slice(4, 10)}`;
}

/** `"$ 1.234,50"` → `1234.5`. */
export function parseMoney(text: string): number {
  return Number(text.replace(/[^\d,]/g, "").replace(",", "."));
}

/** Abre la agenda (SPA vía vite dev con proxy /api, igual que un usuario). */
export async function openAgenda(page: Page, search = "") {
  await page.goto(`/agenda${search}`);
  await page.waitForSelector("main");
}

/** Espera a que NO haya carga en curso: ni skeleton ni regiones con aria-busy. */
export async function waitForLoaded(page: Page) {
  await page.waitForFunction(() => {
    if (document.querySelector("[data-loading]")) return false;
    return !document.querySelector('section[aria-busy="true"]');
  }, null, { timeout: 15_000 });
}

/** Valor numérico de una tarjeta del resumen de caja cuyo rótulo empieza con `label`. */
export async function summaryValue(page: Page, label: RegExp): Promise<number> {
  const card = page.locator('[aria-label="Resumen de caja"] > div').filter({ hasText: label }).first();
  return parseMoney(await card.locator("strong").innerText());
}
