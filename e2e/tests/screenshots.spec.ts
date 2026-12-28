import { test } from "@playwright/test";

/** No son tests: recorren la app con los datos del seed y capturan el manual. */
// docs/manual/ desde la raíz del repo (testDir es e2e/tests)
const OUT = new URL("../../docs/manual/", import.meta.url).pathname;

test("capturas del manual", async ({ page }) => {
  test.setTimeout(120_000);

  // Agenda — vista Semana (default)
  await page.goto("/agenda");
  await page.waitForSelector('[aria-label="Agenda semanal"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}01-agenda-semana.png` });

  // Alta de cita como modal, buscador abierto
  await page.getByRole("button", { name: /Nueva cita/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva cita", exact: true });
  await dialog.locator('input[role="combobox"]').click();
  await dialog.locator('input[role="combobox"]').fill("Carla Ejemplo");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}02-nueva-cita-buscador.png` });

  // Clienta nueva inline
  await dialog.getByRole("option", { name: /\+ Nueva clienta/ }).click();
  await dialog.getByLabel(/^Nombre/).fill("Carla Ejemplo");
  await dialog.getByLabel(/^Teléfono/).fill("+54 11 5555-0000");
  await dialog.locator("select").nth(0).selectOption({ index: 1 });
  await dialog.locator("select").nth(1).selectOption({ index: 1 });
  await page.screenshot({ path: `${OUT}03-nueva-cita-completada.png` });

  // confirmación antes de escribir
  await dialog.getByRole("button", { name: "Crear cita" }).click();
  await page.getByRole("dialog", { name: "Confirmar nueva cita" }).waitFor();
  await page.screenshot({ path: `${OUT}04-confirmar-cita.png` });
  await page.getByRole("dialog", { name: "Confirmar nueva cita" }).getByRole("button", { name: "Confirmar" }).click();
  await dialog.waitFor({ state: "hidden" });

  // vista Lista filtrada por pendientes (así hay botón Completar garantizado)
  await page.goto("/agenda?view=lista&estado=pending");
  await page.waitForSelector("tbody tr");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}05-agenda-lista.png` });

  // completarla → caja reflejada
  await page.getByRole("button", { name: /Completar/ }).first().click();
  await page.getByRole("dialog", { name: "Completar cita" }).getByRole("button", { name: "Confirmar" }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}06-completada-caja.png` });

  // vista Mes
  await page.getByRole("button", { name: "Mes", exact: true }).click();
  await page.waitForSelector('[aria-label="Calendario mensual"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}07-agenda-mes.png` });

  // ficha de cita (desde un chip)
  const chip = page.locator('a[href^="/agenda/cita/"]').first();
  if (await chip.count()) {
    await chip.click();
    await page.waitForSelector("h1");
    await page.screenshot({ path: `${OUT}08-ficha-cita.png` });
  }

  // Servicios
  await page.goto("/servicios");
  await page.waitForSelector("tbody tr");
  await page.screenshot({ path: `${OUT}09-servicios.png` });

  // Clientas
  await page.goto("/clientas");
  await page.waitForSelector("tbody tr");
  await page.screenshot({ path: `${OUT}10-clientas.png` });

  // Caja con gasto nuevo visible
  await page.goto("/caja");
  await page.waitForSelector("tbody tr");
  await page.screenshot({ path: `${OUT}11-caja.png` });
});
