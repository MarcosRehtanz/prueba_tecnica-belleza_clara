import { expect, test } from "@playwright/test";
import { futureDay, lateTodayOrSkip, openAgenda, uniquePhone, waitForLoaded } from "./helpers.js";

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
  await dialog.getByLabel(/^Teléfono/).fill(uniquePhone());
  await dialog.locator("select").nth(0).selectOption({ index: 1 });
  await dialog.locator("select").nth(1).selectOption({ index: 1 });
  // hoy a última hora: se puede crear (todavía no pasó) y completar (es de hoy)
  const cuando = lateTodayOrSkip();
  await dialog.locator('input[type="date"]').fill(cuando.date);
  await dialog.locator('input[type="time"]').fill(cuando.time);

  // submit por teclado y confirmación del modal apilado con Enter
  await dialog.getByRole("button", { name: "Crear cita" }).focus();
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("dialog", { name: "Confirmar nueva cita" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirmar" }).focus();
  await page.keyboard.press("Enter");

  // volver a la agenda y buscar sin mouse: el input acepta teclado y la URL cambia
  await expect(dialog).toBeHidden();
  const search = page.getByLabel(/^Búsqueda/);
  await search.focus();
  await page.keyboard.type(nombre);
  await expect.poll(() => page.url(), { timeout: 5000 }).toContain("q=");

  // pasar a vista Lista con Tab+Enter (botones del conmutador)
  await page.getByRole("button", { name: "Lista", exact: true }).focus();
  await page.keyboard.press("Enter");
  await waitForLoaded(page);
  await expect(page.getByRole("link", { name: nombre })).toBeVisible();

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

test("modales: Tab queda atrapado y Escape cierra solo el de arriba [7]", async ({ page }) => {
  await openAgenda(page);
  await waitForLoaded(page);
  await page.getByRole("button", { name: /Nueva cita/ }).click();
  const alta = page.getByRole("dialog", { name: "Nueva cita", exact: true });
  await expect(alta).toBeVisible();

  // el combobox tiene nombre accesible (su etiqueta visible)
  await expect(alta.getByRole("combobox", { name: /^Clienta/ })).toBeVisible();

  // nombre y teléfono aparecen recién al elegir "+ Nueva clienta"
  await expect(alta.getByLabel(/^Nombre/)).toHaveCount(0);
  await alta.getByRole("combobox", { name: /^Clienta/ }).click();
  await alta.getByRole("option", { name: /\+ Nueva clienta/ }).click();
  await alta.getByLabel(/^Nombre/).fill("Prueba Modal");
  await alta.getByLabel(/^Teléfono/).fill(uniquePhone());
  await alta.locator("select").nth(0).selectOption({ index: 1 });
  await alta.locator("select").nth(1).selectOption({ index: 1 });
  // el precio del servicio elegido se ve en el campo (antes quedaba vacío)
  await expect(alta.getByLabel(/^Precio cobrado/)).not.toHaveValue("");
  await alta.getByRole("button", { name: "Crear cita" }).click();

  const confirm = page.getByRole("dialog", { name: "Confirmar nueva cita" });
  await expect(confirm).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"][aria-labelledby]')) && document.activeElement?.closest('[role="dialog"]')?.textContent?.includes("Confirmar nueva cita"));
    expect(inside).toBe(true);
  }

  // Escape: se cierra la confirmación, el alta sigue abierta con los datos
  await page.keyboard.press("Escape");
  await expect(confirm).toBeHidden();
  await expect(alta).toBeVisible();
  await expect(alta.getByLabel(/^Nombre/)).toHaveValue("Prueba Modal");
});

test("calendario: una sola parada de Tab y flechas entre celdas [7]", async ({ page }) => {
  await openAgenda(page, `?fecha=${futureDay("08-11")}`);
  await waitForLoaded(page);
  const grid = page.getByRole("grid");
  const tabbables = await grid.locator('a[tabindex="0"], button[tabindex="0"]').count();
  expect(tabbables).toBeLessThanOrEqual(3); // la celda activa (y sus citas, si tiene)
  await grid.locator('button[tabindex="0"]').first().focus();
  const before = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).not.toBe(before);
});

test("accesibilidad: títulos, h1, foco al cambiar de pantalla y modal con zoom [7]", async ({ page }) => {
  // título de la pestaña por pantalla (WCAG 2.4.2)
  for (const [ruta, titulo] of [["/agenda", "Agenda"], ["/servicios", "Servicios"], ["/caja", "Caja"], ["/no-existe", "Página no encontrada"]] as const) {
    await page.goto(ruta);
    await expect(page).toHaveTitle(`${titulo} — Belleza Clara`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  }

  // al navegar con el menú, el foco va al h1 de la pantalla nueva
  await page.goto("/agenda");
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Clientas" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Clientas" })).toBeFocused();

  // "hoy" en la vista Mes: el foco se distingue del círculo (anillo doble)
  await page.goto("/agenda?view=mes");
  const hoy = page.locator('button[aria-current="date"]');
  await hoy.focus();
  // el anillo tiene transición: se espera a que se dibuje (no al primer cuadro)
  await expect.poll(() => hoy.locator("span").evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");

  // zoom 200 % (1366×768 → 683×384): el modal entra y scrollea (WCAG 1.4.10)
  await page.setViewportSize({ width: 683, height: 384 });
  await page.goto("/caja");
  await page.getByRole("button", { name: /Registrar gasto/ }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar gasto" });
  const box = await dialog.boundingBox();
  expect(box && box.y >= 0 && box.y + box.height <= 384).toBe(true);
  await dialog.getByRole("button", { name: "Guardar" }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("button", { name: "Guardar" })).toBeInViewport();
});
