import { test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { API, FIXED_TODAY } from "../playwright.manual.config.js";

/**
 * Etapa 1 del manual en PDF: recorre la app sobre la demo sembrada (base propia,
 * "hoy" fijo) y guarda una captura por cada figura de docs/manual-sistema/manual.md.
 * Algunas escriben en la base (una cita nueva): por eso el orden importa.
 */
const OUT = new URL("../../docs/manual-sistema/capturas/", import.meta.url).pathname;
/** Mediodía del día fijo en Buenos Aires (UTC-3). */
const NOW = new Date(`${FIXED_TODAY}T15:00:00Z`);
const VIEWPORTS = {
  escritorio: { width: 1366, height: 820 },
  tablet: { width: 820, height: 1100 },
  movil: { width: 390, height: 844 },
} as const;

async function nueva(browser: Browser, baseURL: string, vp: keyof typeof VIEWPORTS = "escritorio", tema: "light" | "dark" = "light"): Promise<Page> {
  const ctx = await browser.newContext({ baseURL, viewport: VIEWPORTS[vp], deviceScaleFactor: 1.5, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires" });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  // localStorage limpio una sola vez por pestaña (el interruptor de "Simular error" vive en sessionStorage)
  await page.addInitScript((t) => {
    if (!sessionStorage.getItem("__manual")) { localStorage.clear(); sessionStorage.setItem("__manual", "1"); }
    localStorage.setItem("bc-theme", t);
  }, tema);
  return page;
}

/** Espera a que no quede nada cargando (skeletons ni regiones aria-busy). */
async function quieto(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], [data-loading]'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}
async function ir(page: Page, ruta: string): Promise<void> {
  await page.goto(ruta);
  await page.waitForSelector("main h1");
  await quieto(page);
}
async function foto(page: Page, nombre: string, fullPage = false): Promise<void> {
  await page.screenshot({ path: `${OUT}${nombre}.jpg`, type: "jpeg", quality: 80, fullPage, animations: "disabled", caret: "hide" });
}
const ultimoDialogo = (page: Page) => page.getByRole("dialog").last();

test("capturas del manual", async ({ browser, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  const base = baseURL ?? "";
  const p = await nueva(browser, base);

  // ── Agenda
  await ir(p, "/agenda"); await foto(p, "agenda-semana");
  await ir(p, "/agenda?view=dia"); await foto(p, "agenda-dia");
  await ir(p, "/agenda?view=mes"); await foto(p, "agenda-mes");
  await ir(p, "/agenda?view=lista"); await foto(p, "agenda-lista");
  await ir(p, "/agenda?view=lista&q=vidal&estado=completed"); await foto(p, "agenda-filtros");
  await ir(p, "/agenda?view=lista&q=zzzz"); await foto(p, "agenda-vacio");
  await p.route("**/api/appointments?**", (r) => r.abort());
  await p.goto("/agenda?view=lista");
  await p.getByRole("button", { name: /Reintentar/ }).waitFor();
  await foto(p, "agenda-error");
  await p.unroute("**/api/appointments?**");

  // ── Nueva cita: errores, buscador en servidor, clienta nueva, confirmación
  await ir(p, "/agenda");
  await p.getByRole("button", { name: /Nueva cita/ }).click();
  let alta = p.getByRole("dialog", { name: "Nueva cita", exact: true });
  await alta.getByRole("button", { name: "Crear cita", exact: true }).click();
  await alta.getByRole("alert").first().waitFor();
  await foto(p, "cita-errores");

  await ir(p, "/agenda");
  await p.getByRole("button", { name: /Nueva cita/ }).click();
  alta = p.getByRole("dialog", { name: "Nueva cita", exact: true });
  const buscador = alta.locator('input[role="combobox"]');
  await buscador.click();
  await buscador.fill("Carla");
  await alta.getByRole("option").first().waitFor();
  await p.waitForTimeout(300);
  await foto(p, "cita-buscador");
  await buscador.fill("Carla Méndez");
  await alta.getByRole("option", { name: /\+ Nueva clienta/ }).click();
  await alta.getByLabel(/^Teléfono/).fill("+54 11 5555-0142");
  await alta.locator("select").nth(0).selectOption({ index: 1 });
  await alta.locator("select").nth(1).selectOption({ index: 1 });
  await p.waitForTimeout(300);
  await foto(p, "cita-formulario");
  await alta.getByRole("button", { name: "Crear cita" }).click();
  const confirmar = p.getByRole("dialog", { name: "Confirmar nueva cita" });
  await confirmar.waitFor();
  await foto(p, "cita-confirmar");
  await confirmar.getByRole("button", { name: "Confirmar" }).click();
  await alta.waitFor({ state: "hidden" });

  const otra = ((await (await p.request.get(`${API}/api/clients?limit=1`)).json()) as { items: Array<{ phone: string }> }).items[0];
  await ir(p, "/agenda");
  await p.getByRole("button", { name: /Nueva cita/ }).click();
  alta = p.getByRole("dialog", { name: "Nueva cita", exact: true });
  await alta.locator('input[role="combobox"]').click();
  await alta.locator('input[role="combobox"]').fill("Julieta Prueba");
  await alta.getByRole("option", { name: /\+ Nueva clienta/ }).click();
  await alta.getByLabel(/^Teléfono/).fill(otra?.phone ?? "");
  await alta.getByText(/Ese teléfono ya es de/).waitFor();
  await foto(p, "cita-telefono-repetido");
  await p.keyboard.press("Escape");

  // ── Ficha de cita: pendiente superpuesta (a propósito en el seed) y completada
  await ir(p, "/agenda/cita/apt-seed-419"); await foto(p, "ficha-pendiente");
  await p.getByRole("button", { name: /Editar o reprogramar/ }).click();
  await p.waitForTimeout(800);
  await quieto(p);
  await foto(p, "cita-editar-superposicion");
  await p.keyboard.press("Escape");
  await ir(p, "/agenda/cita/apt-seed-014"); await foto(p, "ficha-completada");
  await p.getByRole("button", { name: /Cambiar medio de pago/ }).click();
  await ultimoDialogo(p).waitFor();
  await foto(p, "cita-cambiar-pago");
  await p.keyboard.press("Escape");

  // ── Completar y reversión optimista con "Simular error" [3]
  await ir(p, `/agenda?view=lista&estado=pending&fecha=${FIXED_TODAY}`);
  await p.getByRole("button", { name: /Completar/ }).first().click();
  await p.getByRole("dialog", { name: "Completar cita" }).waitFor();
  await foto(p, "completar-medio-de-pago");
  await p.keyboard.press("Escape");
  await p.locator("summary", { hasText: "Herramientas de prueba" }).click();
  await p.getByRole("checkbox", { name: /Simular error/i }).check();
  await p.getByRole("button", { name: /Completar/ }).first().click();
  await p.getByRole("dialog", { name: "Completar cita" }).getByRole("button", { name: "Confirmar" }).click();
  await p.getByText(/No se pudo guardar.*se revirtió/).waitFor();
  await foto(p, "simular-error");
  await p.getByRole("checkbox", { name: /Simular error/i }).uncheck();

  // ── Catálogo y clientas
  await ir(p, "/servicios"); await foto(p, "servicios");
  await p.getByRole("button", { name: /Nuevo servicio/ }).click();
  const servicio = p.getByRole("dialog", { name: "Nuevo servicio" });
  await servicio.getByLabel(/^Nombre/).fill("A");
  await servicio.getByLabel(/^Precio/).fill("19,999");
  await servicio.getByRole("button", { name: "Agregar", exact: true }).click();
  await servicio.getByRole("alert").first().waitFor();
  await foto(p, "servicio-nuevo-errores");
  await ir(p, "/empleadas"); await foto(p, "empleadas");
  await ir(p, "/clientas"); await foto(p, "clientas");
  await ir(p, "/clientas/cli-1"); await foto(p, "ficha-clienta");

  // ── Caja
  await ir(p, "/caja"); await foto(p, "caja-resumen"); await foto(p, "caja-resumen-completo", true);
  await ir(p, "/caja?periodo=semana"); await foto(p, "caja-semana");
  await ir(p, "/caja/cuentas"); await foto(p, "caja-cuentas");
  await p.getByRole("button", { name: /Hacer arqueo/ }).click();
  await ultimoDialogo(p).getByLabel(/Efectivo contado/).fill("62500");
  await p.waitForTimeout(300);
  await foto(p, "caja-arqueo");
  await p.keyboard.press("Escape");
  for (const [boton, nombre] of [[/Registrar retiro/, "caja-retiro"], [/Mover entre Caja y Cuenta/, "caja-pase"]] as const) {
    await p.getByRole("button", { name: boton }).click();
    await ultimoDialogo(p).waitFor();
    await p.waitForTimeout(200);
    await foto(p, nombre);
    await p.keyboard.press("Escape");
  }
  await ir(p, "/caja/gastos"); await foto(p, "caja-gastos");
  await p.getByRole("button", { name: /Registrar gasto/ }).first().click();
  await ultimoDialogo(p).waitFor();
  await p.waitForTimeout(300);
  await foto(p, "caja-gasto-nuevo");
  await p.keyboard.press("Escape");
  await ir(p, "/caja/comisiones"); await foto(p, "caja-comisiones");
  await p.getByRole("button", { name: /Registrar pago/ }).first().click();
  await ultimoDialogo(p).waitFor();
  await p.waitForTimeout(200);
  await foto(p, "caja-pago-comision");
  await p.keyboard.press("Escape");
  await p.context().close();

  // ── Tema oscuro y anchos
  const oscuro = await nueva(browser, base, "escritorio", "dark");
  await ir(oscuro, "/agenda"); await foto(oscuro, "oscuro-agenda");
  await ir(oscuro, "/caja"); await foto(oscuro, "oscuro-caja");
  await oscuro.context().close();

  const tablet = await nueva(browser, base, "tablet");
  await ir(tablet, "/agenda"); await foto(tablet, "tablet-columna");
  await tablet.getByRole("button", { name: "Expandir el menú" }).click();
  await ultimoDialogo(tablet).waitFor();
  await tablet.waitForTimeout(400);
  await foto(tablet, "tablet-menu");
  await tablet.context().close();

  const movil = await nueva(browser, base, "movil");
  await ir(movil, "/agenda?view=lista"); await foto(movil, "movil-agenda");
  await movil.getByRole("button", { name: "Abrir el menú" }).click();
  await ultimoDialogo(movil).waitFor();
  await movil.waitForTimeout(400);
  await foto(movil, "movil-menu");
  await movil.context().close();
});
