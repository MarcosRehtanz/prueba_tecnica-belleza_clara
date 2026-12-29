import { expect, test } from "@playwright/test";
import { api, futureDay, lateTodayOrSkip, openAgenda, parseMoney, studioDay, uniquePhone, waitForLoaded } from "./helpers.js";

/** F17 — lo que faltaba para el MVP: corregir citas, avisos antes de guardar, ficha de clienta y retiros. */

test.describe.configure({ mode: "serial" });
const SUFIJO = Date.now().toString(36);

async function crearCita(page: import("@playwright/test").Page, nombre: string, dateTime: string, employeeId = "emp-1") {
  const res = await page.request.post(api("/api/appointments"), { data: { clientName: nombre, clientPhone: uniquePhone(), serviceId: "srv-3", employeeId, dateTime } });
  expect(res.status()).toBe(201);
  return (await res.json()) as { id: string; precioCobrado: number };
}

test("reprogramar una cita desde la ficha, con aviso de superposición", async ({ page }) => {
  const otra = `Ocupa ${SUFIJO}`;
  await crearCita(page, otra, `${futureDay("09-09")}T10:00`, "emp-2");
  const cita = await crearCita(page, `Reprograma ${SUFIJO}`, `${futureDay("09-09")}T15:00`, "emp-1");

  await page.goto(`/agenda/cita/${cita.id}`);
  await waitForLoaded(page);
  // una cita futura todavía no se puede completar
  await expect(page.getByRole("button", { name: "Completar" })).toHaveCount(0);
  await expect(page.getByText(/Se va a poder completar desde el día de la cita/)).toBeVisible();

  await page.getByRole("button", { name: "Editar o reprogramar" }).click();
  const dialog = page.getByRole("dialog", { name: /Editar cita/ });
  await dialog.getByLabel(/^Empleada/).selectOption("emp-2");
  await dialog.getByLabel(/^Hora/).fill("10:15");
  // la otra cita de esa empleada está a 15 minutos: aviso (no bloquea)
  await expect(dialog.getByText(new RegExp(`a menos de 30 minutos`))).toBeVisible();
  await expect(dialog.getByText(new RegExp(otra))).toBeVisible();
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByRole("dialog", { name: "Confirmar cambios de la cita" }).getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cita actualizada.")).toBeVisible();
  await expect(page.getByText("10:15 h")).toBeVisible();
});

test("una cita pendiente de un día anterior se corrige sin moverla", async ({ page }) => {
  // el seed deja una cita de ayer sin cerrar
  const ayer = new Date(`${studioDay()}T12:00:00Z`);
  ayer.setUTCDate(ayer.getUTCDate() - 1);
  const fecha = ayer.toISOString().slice(0, 10);
  const lista = (await (await page.request.get(api(`/api/appointments?estado=pending&fecha=${fecha}&limit=1`))).json()) as { items: Array<{ id: string }> };
  const cita = lista.items[0];
  test.skip(!cita, "sin citas pendientes de ayer en el seed");

  await page.goto(`/agenda/cita/${cita?.id}`);
  await waitForLoaded(page);
  await page.getByRole("button", { name: "Editar o reprogramar" }).click();
  const dialog = page.getByRole("dialog", { name: /Editar cita/ });
  await dialog.getByLabel(/^Notas/).fill(`Corregida ${SUFIJO}`);
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByRole("dialog", { name: "Confirmar cambios de la cita" }).getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Cita actualizada.")).toBeVisible();
  await expect(page.getByText(`Corregida ${SUFIJO}`)).toBeVisible();

  // moverla a otra fecha pasada, no
  await page.getByRole("button", { name: "Editar o reprogramar" }).click();
  await dialog.getByLabel(/^Fecha/).fill("2000-01-01");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog.getByText("La cita no puede ser en el pasado").first()).toBeVisible();
});

test("corregir una cita cerrada: cambiar el medio de pago y reabrirla", async ({ page }) => {
  const cita = await crearCita(page, `Corrige ${SUFIJO}`, lateTodayOrSkip().dateTime);
  await page.request.patch(api(`/api/appointments/${cita.id}/status`), { data: { status: "completed", paymentMethod: "cash" } });

  await page.goto(`/agenda/cita/${cita.id}`);
  await waitForLoaded(page);
  await page.getByRole("button", { name: "Cambiar medio de pago" }).click();
  const pago = page.getByRole("dialog", { name: "Cambiar medio de pago" });
  await expect(pago.getByRole("radio", { name: /Transferencia/ })).toBeChecked();
  await pago.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Medio de pago corregido.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Cobrado" })).toContainText("Transferencia");

  await page.getByRole("button", { name: "Reabrir cita" }).click();
  await page.getByRole("dialog", { name: "Reabrir cita" }).getByRole("button", { name: "Reabrir" }).click();
  await expect(page.getByText("Cita reabierta: vuelve a estar pendiente.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Detalle de la cita" }).getByText("Pendiente")).toBeVisible();
  const api_ = await (await page.request.get(api(`/api/appointments/${cita.id}`))).json();
  expect(api_.paymentMethod).toBeUndefined();
});

test("alta de cita: avisa el teléfono repetido antes de confirmar y deja usar a la clienta", async ({ page }) => {
  const existente = (await (await page.request.get(api("/api/clients?limit=1"))).json()).items[0] as { name: string; phone: string };
  await openAgenda(page);
  await waitForLoaded(page);
  await page.getByRole("button", { name: /Nueva cita/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva cita" });
  await dialog.getByRole("combobox", { name: /Clienta/ }).fill("Alguien Nuevo");
  await dialog.getByRole("option", { name: /Nueva clienta/ }).click();
  await dialog.getByLabel(/^Teléfono/).fill(existente.phone);
  await expect(dialog.getByText(new RegExp(`Ese teléfono ya es de ${existente.name}`))).toBeVisible();
  await dialog.getByRole("button", { name: `Usar a ${existente.name}` }).click();
  await expect(dialog.getByText(`Elegida: ${existente.name}`)).toBeVisible();
  await expect(dialog.getByLabel(/^Teléfono/)).toHaveCount(0);
});

test("ficha de clienta con su historial, desde Clientas", async ({ page }) => {
  const nombre = `Ficha ${SUFIJO}`;
  await crearCita(page, nombre, `${futureDay("10-10")}T11:00`);
  await page.goto(`/clientas?q=${encodeURIComponent(nombre)}`);
  await waitForLoaded(page);
  await page.getByRole("link", { name: nombre }).click();
  await expect(page.getByRole("heading", { name: `Clienta · ${nombre}` })).toBeVisible();
  await waitForLoaded(page);
  await expect(page.getByRole("table", { name: new RegExp(`Citas de ${nombre}`) }).getByRole("row")).toHaveCount(2); // encabezado + 1 cita
});

test("retiro de la dueña: baja el saldo de Caja y se puede anular", async ({ page }) => {
  await page.goto("/caja/cuentas");
  await waitForLoaded(page);
  const caja = page.getByRole("region", { name: "Caja", exact: true });
  const antes = parseMoney(await caja.locator("p").first().innerText());

  await page.getByRole("button", { name: "Registrar retiro" }).click();
  const dialog = page.getByRole("dialog", { name: "Registrar retiro" });
  await dialog.getByLabel(/^Monto/).fill("1000");
  await dialog.getByRole("button", { name: "Registrar retiro" }).click();
  await page.getByRole("dialog", { name: "Confirmar retiro" }).getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Retiro registrado.")).toBeVisible();
  await expect.poll(async () => parseMoney(await caja.locator("p").first().innerText())).toBe(Math.round((antes - 1000) * 100) / 100);

  const fila = page.getByRole("row").filter({ hasText: "Retiro de la dueña" }).first();
  await fila.getByRole("button", { name: "Anular" }).click();
  await page.getByRole("dialog", { name: "Anular movimiento" }).getByRole("button", { name: "Anular" }).click();
  await expect(page.getByText("Movimiento anulado.")).toBeVisible();
  await expect.poll(async () => parseMoney(await caja.locator("p").first().innerText())).toBe(antes);
});
