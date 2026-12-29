import { expect, test } from "@playwright/test";
import { api, futureDay, lateTodayOrSkip, openAgenda, summaryValue, uniquePhone, waitForLoaded } from "./helpers.js";

/** [8] Flujo principal completo: semilla → filtrar (URL) → alta con clienta nueva →
 *  marcar completada → reflejo en caja. Un solo `pnpm test:e2e` desde la raíz. */

/** Datos propios y únicos por corrida (el store de E2E se resiembra en cada `pnpm test:e2e`). */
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
  await dialog.getByLabel(/^Teléfono/).fill(uniquePhone());

  // servicio y empleada (solo activos)
  const serviceSelect = dialog.locator("select").filter({ hasText: "Seleccioná un servicio" });
  await serviceSelect.selectOption({ index: 1 });
  const employeeSelect = dialog.locator("select").filter({ hasText: "Seleccioná una empleada" });
  await employeeSelect.selectOption({ index: 1 });

  // fecha/hora precargadas del default; fijar explícitas para determinismo
  await dialog.locator('input[type="date"]').fill(futureDay("03-15"));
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
  await page.getByLabel(/^Búsqueda/).fill(CLIENTA);
  await expect.poll(async () => page.url(), { timeout: 5000 }).toContain("q=");
  await waitForLoaded(page);
  await expect(page.getByRole("link", { name: CLIENTA })).toBeVisible();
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
    data: { clientName: nombre, clientPhone: uniquePhone(), serviceId: "srv-3", employeeId: "emp-1", dateTime: lateTodayOrSkip().dateTime }, // de hoy: las futuras no se pueden completar
  })).json();
  expect(created.status).toBe("pending");

  // vista Lista + búsqueda por su nombre único: fila siempre en página 1
  await openAgenda(page, `?view=lista&q=${encodeURIComponent(nombre)}`);
  await waitForLoaded(page);

  const target = created;

  const fila = page.getByRole("row").filter({ hasText: target.clientName }).first();
  const ingresoAntes = await summaryValue(page, /^Ingresos/);
  await fila.getByRole("button", { name: /Completar/ }).click();
  const confirm = page.getByRole("dialog", { name: "Completar cita" });
  await expect(confirm).toBeVisible();
  // al completar se elige cómo pagó: efectivo (por defecto) o transferencia
  await expect(confirm.getByRole("radio", { name: /Efectivo/ })).toBeChecked();
  await confirm.getByRole("radio", { name: /Transferencia/ }).check();
  await confirm.getByRole("button", { name: "Confirmar" }).click();

  // optimista + server ok: pill Completada, aviso y summary movido [3]
  await expect(fila.getByText("Completada")).toBeVisible();
  await expect(page.getByText("Cita marcada como Completada.")).toBeVisible();
  // el ingreso del resumen sube exactamente el precio cobrado de la cita [3]
  await expect.poll(() => summaryValue(page, /^Ingresos/)).toBe(ingresoAntes + target.precioCobrado);
  // quedó cobrada por transferencia (entra a Cuenta) con la comisión congelada
  const guardada = await (await page.request.get(api(`/api/appointments/${target.id}`))).json();
  expect(guardada).toMatchObject({ status: "completed", paymentMethod: "transfer", commissionPct: expect.any(Number) });

  // --- reversión ante fallo simulado: segunda cita propia, buscada por nombre único ---
  const nombre2 = `Revertir Test ${SUFIJO}`;
  await page.request.post(api("/api/appointments"), {
    data: { clientName: nombre2, clientPhone: uniquePhone(), serviceId: "srv-3", employeeId: "emp-1", dateTime: lateTodayOrSkip().dateTime },
  });
  await page.goto(`/agenda?view=lista&q=${encodeURIComponent(nombre2)}`);
  await waitForLoaded(page);
  const fila2 = page.getByRole("row").filter({ hasText: nombre2 }).first();
  const ingresoAntes2 = await summaryValue(page, /^Ingresos/);
  // la herramienta de demo [3] vive plegada en "Herramientas de prueba"
  await page.locator("summary", { hasText: "Herramientas de prueba" }).click();
  await page.getByRole("checkbox", { name: /Simular error/i }).check();
  // mientras está activa, toda la app avisa con una franja
  await expect(page.getByText(/Modo prueba/)).toBeVisible();
  await fila2.getByRole("button", { name: /Completar/ }).click();
  await page.getByRole("dialog", { name: "Completar cita" }).getByRole("button", { name: "Confirmar" }).click();

  // toast de error Y la fila vuelve a Pendiente (reversión) [3]
  await expect(page.getByText(/No se pudo guardar.*se revirtió/)).toBeVisible();
  await expect(fila2.getByText("Pendiente")).toBeVisible();
  // …y el resumen vuelve a su valor previo
  expect(await summaryValue(page, /^Ingresos/)).toBe(ingresoAntes2);
  await page.getByRole("checkbox", { name: /Simular error/i }).uncheck();
});

test("caja registra gasto y ajusta balance neto", async ({ page }) => {
  await page.goto("/caja");
  await waitForLoaded(page);

  // monto con centavos (cualquier valor de 2 decimales debe aceptarse, p. ej. 2.519,99)
  const MONTO = 2500 + (Date.now() % 900) / 100;
  const CONCEPTO = `Algodón ${SUFIJO}`;
  const antes = await (await page.request.get(api("/api/cash/summary"))).json();

  await page.getByRole("button", { name: /Registrar gasto/ }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar gasto" });
  await dialog.getByLabel(/^Concepto/).fill(CONCEPTO);
  await dialog.getByLabel(/^Categoría/).fill("Insumos");
  await dialog.getByLabel(/^Monto/).fill(MONTO.toFixed(2).replace(".", ","));
  await dialog.getByLabel(/^Fecha/).fill(futureDay("01-05"));
  // relaciones opcionales del gasto: rubro y empleada
  await dialog.getByLabel(/^Rubro/).selectOption("UNAS");
  await dialog.getByLabel(/^Empleada/).selectOption({ index: 1 });
  const empleada = await dialog.getByLabel(/^Empleada/).evaluate((el) => (el instanceof HTMLSelectElement ? el.selectedOptions[0]?.textContent ?? "" : ""));
  await dialog.getByRole("button", { name: "Guardar" }).click();
  // regla de interacción 3: el formulario pide confirmación antes de escribir
  const confirmGasto = page.getByRole("dialog", { name: "Confirmar nuevo gasto" });
  await expect(confirmGasto).toBeVisible();
  await confirmGasto.getByRole("button", { name: "Confirmar" }).click();

  await expect(page.getByText("Gasto registrado.")).toBeVisible();
  const despues = await (await page.request.get(api("/api/cash/summary"))).json();
  expect(Math.round(despues.expenses * 100)).toBe(Math.round((antes.expenses + MONTO) * 100));
  expect(despues.balance).toBe(Math.round((despues.income - despues.commissions - despues.expenses) * 100) / 100);
  // la pestaña Gastos muestra los del período: se abre el mes del gasto
  await page.goto(`/caja/gastos?fecha=${futureDay("01-05")}`);
  await waitForLoaded(page);
  await expect(page.getByRole("cell", { name: CONCEPTO })).toBeVisible();
  const filaGasto = page.getByRole("row").filter({ hasText: CONCEPTO });
  await expect(filaGasto).toContainText("Uñas");
  await expect(filaGasto).toContainText(empleada);
  // las fechas se muestran como en el resto de la app (dd/mm/aaaa)
  await expect(page.getByRole("row").filter({ hasText: CONCEPTO }).getByRole("cell").first()).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);
});

test("URL con filtros inválidos abre la agenda sin romper [4]", async ({ page }) => {
  await openAgenda(page, "?view=xx&estado=foo&page=-3&fecha=2026-13-01");
  await waitForLoaded(page);
  await expect(page.getByRole("heading", { name: "Agenda" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Semana", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/no-existe");
  await expect(page.getByText("No encontramos esta página.")).toBeVisible();
});

test("semana: varias citas en la misma franja se ven y el resumen es del período", async ({ page }) => {
  const dia = futureDay("02-10");
  const nombres = [`Doble A ${SUFIJO}`, `Doble B ${SUFIJO}`];
  for (const clientName of nombres) {
    const res = await page.request.post(api("/api/appointments"), {
      data: { clientName, clientPhone: uniquePhone(), serviceId: "srv-3", employeeId: "emp-1", dateTime: `${dia}T11:00` },
    });
    expect(res.status()).toBe(201);
  }
  await openAgenda(page, `?fecha=${dia}`);
  await waitForLoaded(page);
  for (const n of nombres) await expect(page.getByRole("link", { name: new RegExp(n) })).toBeVisible();
  // resumen = citas de ESTA semana (las dos pendientes), no el histórico
  await expect(page.locator('[aria-label="Resumen de caja"] > div').filter({ hasText: /^Pendiente/ }).locator("strong")).toHaveText("2");
  // navegar de semana no es "filtrar": no aparece Limpiar filtros
  await page.getByRole("button", { name: "Ir a la semana siguiente" }).click();
  await expect(page.getByRole("button", { name: "Limpiar filtros" })).toHaveCount(0);
});
