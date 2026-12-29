import { expect, test, type Page } from "@playwright/test";
import { FIXED_TODAY } from "../playwright.visual.config.js";

/** Mediodía del día fijo en Buenos Aires (UTC-3): "hoy" del navegador = hoy de la demo. */
const NOW = new Date(`${FIXED_TODAY}T15:00:00Z`);

const VIEWPORTS = {
  escritorio: { width: 1366, height: 800 },
  tablet: { width: 820, height: 1100 },
  movil: { width: 390, height: 844 },
} as const;

const PANTALLAS: Array<[nombre: string, ruta: string]> = [
  ["agenda-semana", "/agenda"],
  ["agenda-dia", "/agenda?view=dia"],
  ["agenda-mes", "/agenda?view=mes"],
  ["agenda-lista", "/agenda?view=lista"],
  ["agenda-sin-resultados", "/agenda?view=lista&q=zzzz"],
  // completada con descuento y notas (cobro, comisión, corregir)
  ["ficha-cita", "/agenda/cita/apt-seed-014"],
  // pendiente y superpuesta a propósito con otra de la misma empleada (Editar / aviso)
  ["ficha-cita-pendiente", "/agenda/cita/apt-seed-419"],
  // la clienta más frecuente de la demo: su historial paginado
  ["ficha-clienta", "/clientas/cli-1"],
  ["servicios", "/servicios"],
  ["empleadas", "/empleadas"],
  ["clientas", "/clientas"],
  ["caja", "/caja"],
  ["caja-cuentas", "/caja/cuentas"],
  ["caja-gastos", "/caja/gastos"],
  ["caja-comisiones", "/caja/comisiones"],
  ["no-encontrada", "/no-existe"],
  // catálogo del sistema de diseño: un cambio en cualquier componente base se ve acá
  ["sistema-de-diseno", "/estilos"],
];

/** Espera a que no quede nada cargando (skeletons ni regiones aria-busy). */
async function settled(page: Page) {
  // los ejemplos del catálogo /estilos (data-demo) muestran carga a propósito
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]:not([data-demo] *), [data-loading]:not([data-demo] *)'));
  await page.evaluate(() => document.fonts.ready);
}

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(vpName, () => {
    test.use({ viewport });
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      // la casilla de demo persistida no debe colarse entre corridas
      await page.addInitScript(() => localStorage.clear());
    });

    for (const [nombre, ruta] of PANTALLAS) {
      test(nombre, async ({ page }) => {
        await page.goto(ruta);
        await settled(page);
        await expect(page).toHaveScreenshot(`${nombre}-${vpName}.png`, { fullPage: true });
      });
    }

    test("modal-nueva-cita-errores", async ({ page }) => {
      await page.goto("/agenda");
      await settled(page);
      await page.getByRole("button", { name: /Nueva cita/ }).click();
      const dialog = page.getByRole("dialog", { name: "Nueva cita", exact: true });
      await dialog.getByRole("button", { name: "Crear cita", exact: true }).click();
      await expect(dialog.getByRole("alert").first()).toBeVisible();
      await expect(page).toHaveScreenshot(`modal-nueva-cita-errores-${vpName}.png`);
    });

    test("modal-completar-medio-de-pago", async ({ page }) => {
      // las de hoy (fecha fija): solo una cita de hoy o anterior se puede completar
      await page.goto(`/agenda?view=lista&estado=pending&fecha=${FIXED_TODAY}`);
      await settled(page);
      await page.getByRole("button", { name: /Completar/ }).first().click();
      await expect(page.getByRole("dialog", { name: "Completar cita" })).toBeVisible();
      await expect(page).toHaveScreenshot(`modal-completar-medio-de-pago-${vpName}.png`);
    });

    test("caja-ganancia-por-rubro", async ({ page }) => {
      await page.goto("/caja");
      await settled(page);
      // siempre visible (antes era desplegable): se captura la sección completa
      await page.getByRole("region", { name: "Ganancia por rubro" }).scrollIntoViewIfNeeded();
      await expect(page).toHaveScreenshot(`caja-ganancia-por-rubro-${vpName}.png`, { fullPage: true });
    });
  });
}

/**
 * Tema oscuro: las pantallas con más variedad de colores (estados, gráficos,
 * etiquetas, avisos), en escritorio y celular. El tema se fija por
 * localStorage, como lo guarda el selector.
 */
const OSCURAS: Array<[nombre: string, ruta: string]> = [
  ["agenda-semana", "/agenda"],
  ["agenda-lista", "/agenda?view=lista"],
  ["ficha-cita", "/agenda/cita/apt-seed-014"],
  ["clientas", "/clientas"],
  ["caja", "/caja"],
  ["caja-cuentas", "/caja/cuentas"],
  ["caja-comisiones", "/caja/comisiones"],
];

for (const vpName of ["escritorio", "movil"] as const) {
  test.describe(`oscuro ${vpName}`, () => {
    test.use({ viewport: VIEWPORTS[vpName] });
    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(() => { localStorage.clear(); localStorage.setItem("bc-theme", "dark"); });
    });
    for (const [nombre, ruta] of OSCURAS) {
      test(nombre, async ({ page }) => {
        await page.goto(ruta);
        await settled(page);
        await expect(page).toHaveScreenshot(`oscuro-${nombre}-${vpName}.png`, { fullPage: true });
      });
    }
  });
}

test.describe("oscuro escritorio modal", () => {
  test.use({ viewport: VIEWPORTS.escritorio });
  test("modal-completar-medio-de-pago", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.addInitScript(() => { localStorage.clear(); localStorage.setItem("bc-theme", "dark"); });
    await page.goto(`/agenda?view=lista&estado=pending&fecha=${FIXED_TODAY}`);
    await settled(page);
    await page.getByRole("button", { name: /Completar/ }).first().click();
    await expect(page.getByRole("dialog", { name: "Completar cita" })).toBeVisible();
    await expect(page).toHaveScreenshot("oscuro-modal-completar-escritorio.png");
  });
});
