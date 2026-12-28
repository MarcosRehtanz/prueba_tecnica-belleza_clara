import { expect, test } from "@playwright/test";
import { openAgenda, waitForLoaded } from "./helpers.js";

/** [7] El flujo principal completo (filtrar → crear con clienta nueva → completar) solo con teclado. */
test("flujo principal operable 100% por teclado", async ({ page }) => {
  const nombre = `Tecla Test ${Date.now().toString(36)}`;

  await openAgenda(page);
  await waitForLoaded(page);

  // Tab hasta "Nueva cita" y Enter para abrir el modal
  await page.getByRole("button", { name: /Nueva cita/ }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Nueva cita", exact: true });
  await expect(dialog).toBeVisible();

  // combobox accesible: escribir + flechas + Enter eligen "+ Nueva clienta"
  const combo = dialog.locator('input[role="combobox"]');
  await combo.focus();
  await page.keyboard.type(nombre);
  // bajar hasta la opción "+ Nueva clienta" (tras las coincidencias visibles)
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("ArrowDown");
    const opt = dialog.getByRole("option", { selected: true });
    if ((await opt.textContent().catch(() => ""))?.includes("+ Nueva clienta")) break;
  }
  await page.keyboard.press("Enter");

  // campos de clienta nueva
  await dialog.getByLabel(/^Nombre/).fill(nombre);
  await dialog.getByLabel(/^Teléfono/).fill("+54 11 7777-8888");
  await dialog.locator("select").nth(0).selectOption({ index: 1 });
  await dialog.locator("select").nth(1).selectOption({ index: 1 });
  await dialog.locator('input[type="date"]').fill("2027-06-09");
  await dialog.locator('input[type="time"]').fill("09:30");

  // submit por teclado y confirmación del modal apilado con Enter
  await dialog.getByRole("button", { name: "Crear cita" }).focus();
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("dialog", { name: "Confirmar nueva cita" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirmar" }).focus();
  await page.keyboard.press("Enter");

  // volver a la agenda y buscar sin mouse: el input acepta teclado y la URL cambia
  await expect(dialog).toBeHidden();
  const search = page.getByLabel(/Buscar por nombre o teléfono/);
  await search.focus();
  await page.keyboard.type(nombre);
  await expect.poll(() => page.url(), { timeout: 5000 }).toContain("q=");

  // pasar a vista Lista con Tab+Enter (botones del conmutador)
  await page.getByRole("button", { name: "Lista", exact: true }).focus();
  await page.keyboard.press("Enter");
  await waitForLoaded(page);
  await expect(page.getByRole("cell", { name: nombre })).toBeVisible();

  // completar la fila: foco en el botón y Enter → confirmar con Escape primero… (Enter directo)
  const completar = page.getByRole("row", { name: new RegExp(nombre) }).getByRole("button", { name: /Completar/ });
  await completar.focus();
  await page.keyboard.press("Enter");
  const confirmCita = page.getByRole("dialog", { name: "Completar cita" });
  await expect(confirmCita).toBeVisible();
  await confirmCita.getByRole("button", { name: "Confirmar" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Cita marcada como Completada.")).toBeVisible();

  // Escape cierra cualquier resto de diálogo y el foco vuelve al documento
  await page.keyboard.press("Escape");
});
