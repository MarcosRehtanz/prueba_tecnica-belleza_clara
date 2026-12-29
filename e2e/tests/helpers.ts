import { test, type Page } from "@playwright/test";

/** API de E2E directa para preparar/asertar datos (puerto propio, ver playwright.config). */
export const api = (path: string) => `http://localhost:3101${path}`;

/** Año siguiente: las citas de prueba siempre quedan en el futuro (la API rechaza el pasado). */
export const NEXT_YEAR = new Date().getFullYear() + 1;

/** Hoy en la zona del estudio (`AAAA-MM-DD`). */
export const studioDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

/** Hora actual en la zona del estudio, en minutos desde la medianoche. */
function studioMinutesNow(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date()).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

let lateOffset = 0;
/**
 * Fecha y hora de HOY unos minutos más tarde que ahora: todavía no pasó (se
 * puede crear) y es de hoy (se puede completar; las futuras no). Cada llamada
 * usa otro horario. Antes usaba 23:40 fijo y las pruebas fallaban corridas
 * después de esa hora. Si ya no queda tiempo hoy, devuelve `null` (la prueba
 * se saltea: cerca de medianoche no existe una cita "de hoy y futura").
 */
export function lateToday(): { date: string; time: string; dateTime: string } | null {
  const minutes = Math.max(studioMinutesNow() + 3, 20 * 60) + lateOffset;
  lateOffset += 2;
  if (minutes > 23 * 60 + 59) return null;
  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const date = studioDay();
  return { date, time, dateTime: `${date}T${time}` };
}

/** `lateToday()` o saltea la prueba (con el motivo) si ya no queda tiempo hoy. */
export function lateTodayOrSkip(): { date: string; time: string; dateTime: string } {
  const when = lateToday();
  test.skip(!when, "Cerca de medianoche no hay una cita de hoy que todavía no haya pasado: correr de nuevo después de las 00:00.");
  if (!when) throw new Error("salteada");
  return when;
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
