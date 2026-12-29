import { expect, test } from "@playwright/test";
import { NEXT_YEAR, api, futureDay, parseMoney, waitForLoaded } from "./helpers.js";

/** F15 — Caja y cuenta, comisiones, períodos y gastos fijos. */

test.describe.configure({ mode: "serial" });

test("período en la URL y pestañas que lo conservan", async ({ page }) => {
  await page.goto(`/caja?periodo=semana&fecha=${futureDay("03-10")}`);
  await waitForLoaded(page);
  await expect(page.getByRole("button", { name: "Semana", exact: true })).toHaveAttribute("aria-pressed", "true");
  // las tarjetas comparan contra el período anterior
  await expect(page.getByRole("region", { name: "Resultado del período" })).toContainText(/vs\./);

  await page.getByRole("navigation", { name: "Secciones de caja" }).getByRole("link", { name: "Gastos" }).click();
  await expect(page).toHaveURL(/\/caja\/gastos\?.*periodo=semana/);
  await expect(page.getByRole("link", { name: "Gastos" })).toHaveAttribute("aria-current", "page");

  // cambiar el período (o moverse con las flechas) se queda en la pestaña actual
  await page.getByRole("navigation", { name: "Secciones de caja" }).getByRole("link", { name: "Comisiones" }).click();
  await expect(page).toHaveURL(/\/caja\/comisiones/);
  await page.getByRole("button", { name: "Día", exact: true }).click();
  await expect(page).toHaveURL(/\/caja\/comisiones\?.*periodo=dia/);
  await page.getByRole("button", { name: "Día anterior" }).click();
  await expect(page).toHaveURL(/\/caja\/comisiones\?.*periodo=dia/);
  await page.getByRole("button", { name: "Mes", exact: true }).click();
  await expect(page).toHaveURL(/\/caja\/comisiones/);
  await expect(page.getByRole("link", { name: "Comisiones" })).toHaveAttribute("aria-current", "page");

  // una URL manipulada no rompe: valores inválidos se descartan (vuelve a Mes)
  await page.goto("/caja?periodo=anio&fecha=2026-02-30");
  await waitForLoaded(page);
  await expect(page.getByRole("button", { name: "Mes", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("arqueo de Caja: muestra la diferencia y deja el saldo en lo contado", async ({ page }) => {
  await page.goto("/caja/cuentas");
  await waitForLoaded(page);
  const tarjeta = page.getByRole("region", { name: "Caja", exact: true });
  const saldo = parseMoney(await tarjeta.locator("p").first().innerText());

  await tarjeta.getByRole("button", { name: "Hacer arqueo" }).click();
  const dialog = page.getByRole("dialog", { name: "Arqueo de Caja" });
  const contado = Math.max(0, saldo - 100);
  await dialog.getByLabel(/Efectivo contado/).fill(contado.toFixed(2).replace(".", ","));
  await expect(dialog.getByText(saldo >= 100 ? "Faltan $ 100,00." : /Faltan|Coincide/)).toBeVisible();
  await dialog.getByRole("button", { name: "Registrar arqueo" }).click();
  const confirm = page.getByRole("dialog", { name: "Confirmar arqueo" });
  await confirm.getByRole("button", { name: "Confirmar" }).click();

  await expect(page.getByText(/arqueo registrado|el arqueo coincide/)).toBeVisible();
  await expect.poll(async () => parseMoney(await tarjeta.locator("p").first().innerText())).toBe(contado);
  // la diferencia aparece como movimiento "Ajuste por arqueo"
  await expect(page.getByRole("row").filter({ hasText: "Ajuste por arqueo" }).first()).toBeVisible();
});

test("comisiones: registrar un pago baja lo adeudado; anularlo lo devuelve", async ({ page }) => {
  await page.goto("/caja/comisiones");
  await waitForLoaded(page);
  const fila = page.getByRole("row").filter({ hasText: "Lucía Paredes" }).first();
  const debeAntes = parseMoney(await fila.locator("td").nth(5).innerText());

  await fila.getByRole("button", { name: "Registrar pago" }).click();
  const dialog = page.getByRole("dialog", { name: /Pago de comisión/ });
  await dialog.getByLabel(/^Monto/).fill("1000");
  await dialog.getByRole("radio", { name: /Transferencia/ }).check();
  await dialog.getByRole("button", { name: "Registrar pago" }).click();
  const confirm = page.getByRole("dialog", { name: "Confirmar pago de comisión" });
  await expect(confirm).toContainText("sale de Cuenta");
  await confirm.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Pago a Lucía Paredes registrado.")).toBeVisible();
  await expect.poll(async () => parseMoney(await fila.locator("td").nth(5).innerText())).toBe(Math.round((debeAntes - 1000) * 100) / 100);

  // anular (con confirmación) devuelve la deuda
  const pago = page.getByRole("row").filter({ hasText: "Lucía Paredes" }).filter({ hasText: "Transferencia" }).filter({ has: page.getByRole("button", { name: "Anular" }) }).first();
  await pago.getByRole("button", { name: "Anular" }).click();
  await page.getByRole("dialog", { name: "Anular pago" }).getByRole("button", { name: "Anular pago" }).click();
  await expect(page.getByText("Pago anulado.")).toBeVisible();
  await expect.poll(async () => parseMoney(await fila.locator("td").nth(5).innerText())).toBe(debeAntes);
});

test("repetir los gastos fijos del mes anterior (con vista previa y sin duplicar)", async ({ page }) => {
  const concepto = `Alquiler E2E ${Date.now().toString(36)}`;
  const res = await page.request.post(api("/api/expenses"), {
    data: { concept: concepto, category: "Local", amount: 150000, date: `${NEXT_YEAR}-06-30`, kind: "fixed", paymentMethod: "transfer" },
  });
  expect(res.status()).toBe(201);

  await page.goto(`/caja/gastos?fecha=${NEXT_YEAR}-07-01`);
  await waitForLoaded(page);
  await page.getByRole("button", { name: /Repetir gastos fijos de junio/ }).click();
  const confirm = page.getByRole("dialog", { name: "Repetir gastos fijos de junio" });
  await expect(confirm).toContainText(concepto);
  await expect(confirm).toContainText(`30/07/${NEXT_YEAR}`);
  await confirm.getByRole("button", { name: /^Cargar/ }).click();
  await expect(page.getByText(/Se cargó 1 gasto fijo|Se cargaron/)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: concepto })).toContainText("Fijo");
  // ya están cargados: el botón desaparece
  await expect(page.getByRole("button", { name: /Repetir gastos fijos de junio/ })).toHaveCount(0);
});

test("empleada: la comisión se valida con el esquema compartido", async ({ page }) => {
  await page.goto("/empleadas");
  await waitForLoaded(page);
  await page.getByRole("button", { name: /Nueva empleada/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva empleada" });
  await dialog.getByLabel(/^Nombre/).fill("Comisión E2E");
  await dialog.getByLabel(/^Comisión/).fill("120");
  await dialog.getByRole("button", { name: "Agregar" }).click();
  await expect(dialog.getByText("La comisión no puede superar el 100 %")).toBeVisible();
});
