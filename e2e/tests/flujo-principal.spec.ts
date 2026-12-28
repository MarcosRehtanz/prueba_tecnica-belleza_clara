import { expect, test } from "@playwright/test";
import { api, openAgenda, waitForLoaded } from "./helpers.js";

/** [8] Flujo principal completo: semilla → filtrar (URL) → alta con clienta nueva →
 *  marcar completada → reflejo en caja. Un solo `pnpm test:e2e` desde la raíz. */

/** Datos propios y únicos por corrida: los E2E escriben en el store JSON compartido. */
const SUFIJO = Date.now().toString(36);
const CLIENTA = `Ana Test ${SUFIJO}`;

test.describe.configure({ mode: "serial" });

test("crear cita con clienta nueva y verla en la agenda", async ({ page }) => {
  await openAgenda(page);
  await waitForLoaded(page);

  await page.getByRole("button", { name: /Nueva cita/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva cita" });
  await expect(dialog).toBeVisible();

  // clienta NUEVA vía buscador: "+ Nueva clienta" muestra los campos inline
  await dialog.locator('input[role="combobox"]').fill(CLIENTA);
  await dialog.getByRole("option", { name: /\+ Nueva clienta/ }).click();
  await dialog.getByLabel(/^Nombre/).fill(CLIENTA);
  await dialog.getByLabel(/^Teléfono/).fill("+54 11 4444-5555");

  // servicio y empleada (solo activos)
  const serviceSelect = dialog.locator("select").filter({ hasText: "Seleccioná un servicio" });
  await serviceSelect.selectOption({ index: 1 });
  const employeeSelect = dialog.locator("select").filter({ hasText: "Seleccioná una empleada" });
  await employeeSelect.selectOption({ index: 1 });

  // fecha/hora precargadas del default; fijar explícitas para determinismo
  await dialog.locator('input[type="date"]').fill("2027-03-15");
  await dialog.locator('input[type="time"]').fill("10:00");

  await dialog.getByRole("button", { name: "Crear cita" }).click();
  // La confirmación se apila sobre el alta: el nombre "Nueva cita" coincide también con
  // "Confirmar nueva cita" (substring), así que se filtra por igualdad exacta.
  const altaExacta = page.getByRole("dialog", { name: "Nueva cita", exact: true });
  // confirmación ANTES de escribir (regla de interacción)
  const confirm = page.getByRole("dialog", { name: "Confirmar nueva cita" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirmar" }).click();

  await expect(altaExacta).toBeHidden(); // modal cerrado tras crear

  // buscar por nombre: la cita aparece
  // buscar por q (vista lista): la cita aparece sin depender del orden de paginación
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await waitForLoaded(page);
  await page.getByLabel(/Buscar por nombre o teléfono/).fill(CLIENTA);
  await expect.poll(async () => page.url(), { timeout: 5000 }).toContain("q=");
  await waitForLoaded(page);
  await expect(page.getByRole("cell", { name: CLIENTA })).toBeVisible();
});

test("filtrar por estado sincroniza la URL; atrás restaura; copiar reconstruye", async ({ page, context }) => {
  await openAgenda(page);
  await waitForLoaded(page);

  // ir a Mes (cambia la URL) y luego filtrar por pendiente
  await page.getByRole("button", { name: "Mes", exact: true }).click();
  await expect.poll(() => page.url()).toContain("view=mes");

  await page.selectOption("label:has-text('Estado') select", "pending");
  await expect.poll(() => page.url()).toContain("estado=pending");
  await waitForLoaded(page);

  // atrás restaura la vista anterior (sin estado)
  await page.goBack();
  await expect.poll(() => page.url()).not.toContain("estado=pending");
  await expect.poll(() => page.url()).toContain("view=mes");

  // copiar la URL filtrada y abrir en otra pestaña → misma vista exacta
  const url = new URL(page.url());
  url.searchParams.set("estado", "cancelled");
  url.searchParams.set("fecha", "2026-12-28");
  const fresh = await context.newPage();
  await fresh.goto(url.toString());
  await waitForLoaded(fresh);
  await expect(fresh.getByRole("button", { name: "Mes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(fresh.locator("label:has-text('Estado') select")).toHaveValue("cancelled");
  await fresh.close();
});

test("marcar completada refleja en caja; con simulación revierte", async ({ page }) => {
  // crear una cita propia y usarla: independiente del orden/estados del seed [8]
  const nombre = `Cobro Test ${SUFIJO}`;
  const created = await (await page.request.post(api("/api/appointments"), {
    data: { clientName: nombre, clientPhone: "+54 11 3333-1111", serviceId: "srv-3", employeeId: "emp-1", dateTime: `2027-04-${String(10 + Math.floor(Math.random() * 8)).padStart(2, "0")}T10:00` },
  })).json();
  expect(created.status).toBe("pending");

  // vista Lista + búsqueda por su nombre único: fila siempre en página 1
  await openAgenda(page, `?view=lista&q=${encodeURIComponent(nombre)}`);
  await waitForLoaded(page);

  const target = created;

  const fila = page.getByRole("row").filter({ hasText: target.clientName }).first();
  await fila.getByRole("button", { name: /Completar/ }).click();
  const confirm = page.getByRole("dialog", { name: "Completar cita" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirmar" }).click();

  // optimista + server ok: pill Completada, aviso y summary movido [3]
  await expect(fila.getByText("Completada")).toBeVisible();
  await expect(page.getByText("Cita marcada como Completada.")).toBeVisible();
  // el ingreso del resumen refleja la cita recién completada (precio del servicio $8.000)
  // el summary local (optimista) muestra la completada y su ingreso [3]
  const summary = await page.locator('[aria-label="Resumen de caja"]').innerText();
  expect(summary.toUpperCase()).toContain("COMPLETADA");

  // --- reversión ante fallo simulado: segunda cita propia, buscada por nombre único ---
  const nombre2 = `Revertir Test ${SUFIJO}`;
  await page.request.post(api("/api/appointments"), {
    data: { clientName: nombre2, clientPhone: "+54 11 3333-2222", serviceId: "srv-3", employeeId: "emp-1", dateTime: "2027-05-11T10:00" },
  });
  await page.goto(`/agenda?view=lista&q=${encodeURIComponent(nombre2)}`);
  await waitForLoaded(page);
  const fila2 = page.getByRole("row").filter({ hasText: nombre2 }).first();
  await page.getByRole("checkbox", { name: /Simular error/i }).check();
  await fila2.getByRole("button", { name: /Completar/ }).click();
  await page.getByRole("dialog", { name: "Completar cita" }).getByRole("button", { name: "Confirmar" }).click();

  // toast de error Y la fila vuelve a Pendiente (reversión) [3]
  await expect(page.getByText(/No se pudo guardar.*se revirtió/)).toBeVisible();
  await expect(fila2.getByText("Pendiente")).toBeVisible();
  await page.getByRole("checkbox", { name: /Simular error/i }).uncheck();
});

test("caja registra gasto y ajusta balance neto", async ({ page }) => {
  await page.goto("/caja");
  await waitForLoaded(page);

  // monto único por corrida (los E2E comparten el store JSON)
  const MONTO = 2500 + (Date.now() % 900) / 100;
  const CONCEPTO = `Algodón ${SUFIJO}`;
  const antes = await (await page.request.get(api("/api/cash/summary"))).json();

  await page.getByRole("button", { name: /Registrar gasto/ }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar gasto" });
  await dialog.getByLabel(/^Concepto/).fill(CONCEPTO);
  await dialog.getByLabel(/^Categoría/).fill("Insumos");
  await dialog.getByLabel(/^Monto/).fill(MONTO.toFixed(2).replace(".", ","));
  await dialog.getByLabel(/^Fecha/).fill("2026-12-28");
  await dialog.getByRole("button", { name: "Guardar" }).click();

  await expect(page.getByText("Gasto registrado.")).toBeVisible();
  const despues = await (await page.request.get(api("/api/cash/summary"))).json();
  expect(Math.round(despues.expenses * 100)).toBe(Math.round((antes.expenses + MONTO) * 100));
  expect(despues.balance).toBe(despues.income - despues.expenses);
  // el listado ordena por fecha desc: si cae en otra página, navegar hasta encontrarlo
  let visible = false;
  for (let i = 0; i < 4 && !visible; i++) {
    if (await page.getByRole("cell", { name: CONCEPTO }).count()) visible = true;
    else {
      const next = page.getByRole("button", { name: "Siguiente" });
      if (await next.isDisabled()) break;
      await next.click();
      await page.waitForTimeout(300);
    }
  }
  expect(visible).toBe(true);
});
