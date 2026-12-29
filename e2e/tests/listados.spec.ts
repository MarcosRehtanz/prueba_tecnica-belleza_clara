import { expect, test } from "@playwright/test";
import { api, openAgenda, waitForLoaded } from "./helpers.js";

/** Paginado real en el servidor: página y búsqueda viven en la URL [4]. */

test("clientas: buscar y paginar escriben la URL; atrás restaura; URL inválida no rompe", async ({ page }) => {
  const total = (await (await page.request.get(api("/api/clients?limit=1"))).json()).total as number;
  await page.goto("/clientas");
  await waitForLoaded(page);
  await expect(page.getByRole("navigation", { name: "Paginación de clientas" })).toContainText(`${total} clientas`);

  if (total > 10) {
    await page.getByRole("navigation", { name: "Paginación de clientas" }).getByRole("button", { name: "Siguiente" }).click();
    await expect(page).toHaveURL(/page=2/);
    await waitForLoaded(page);
    await page.goBack();
    await expect(page).not.toHaveURL(/page=2/);
  }

  // búsqueda por un tramo del nombre de una clienta real
  const first = (await (await page.request.get(api("/api/clients?limit=1"))).json()).items[0] as { name: string };
  const tramo = first.name.split(" ")[0] ?? first.name;
  await page.getByLabel("Buscar clienta").fill(tramo);
  await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(tramo)}`));
  await waitForLoaded(page);
  await expect(page.getByRole("row").filter({ hasText: first.name }).first()).toBeVisible();

  // sin coincidencias: estado vacío con acción
  await page.getByLabel("Buscar clienta").fill("zzzz-no-existe");
  await expect(page.getByText(/Ninguna clienta coincide/)).toBeVisible();
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(page).not.toHaveURL(/q=/);

  await page.goto("/clientas?page=abc&q=");
  await waitForLoaded(page);
  await expect(page.getByRole("heading", { name: "Clientas" })).toBeVisible();
});

test("alta de cita: el buscador de clienta consulta al servidor", async ({ page }) => {
  const client = (await (await page.request.get(api("/api/clients?limit=1&page=2"))).json()).items[0] as { name: string; phone: string };
  await openAgenda(page);
  await waitForLoaded(page);
  await page.getByRole("button", { name: /Nueva cita/ }).click();
  const dialog = page.getByRole("dialog", { name: "Nueva cita" });
  const combo = dialog.getByRole("combobox", { name: /Clienta/ });
  // por teléfono (sin espacios ni guiones): la API normaliza
  await combo.fill(client.phone.replace(/[^0-9]/g, "").slice(-7));
  const option = dialog.getByRole("option", { name: new RegExp(client.name) });
  await expect(option).toBeVisible();
  await option.click();
  await expect(dialog.getByText(`Elegida: ${client.name}`)).toBeVisible();
});

test("caja: gastos y movimientos paginados con filtros en la URL", async ({ page }) => {
  await page.goto("/caja/cuentas");
  await waitForLoaded(page);
  await page.getByRole("group", { name: "Cuenta" }).getByRole("button", { name: "Caja" }).click();
  // se queda en la pestaña (antes volvía al Resumen)
  await expect(page).toHaveURL(/\/caja\/cuentas\?.*cuenta=cash/);
  await waitForLoaded(page);
  const cuentas = await page.getByRole("row").filter({ has: page.getByRole("cell", { name: /^Cuenta$/ }) }).count();
  expect(cuentas).toBe(0); // solo movimientos de Caja

  // al cambiar de pestaña, el filtro y la página de la anterior se limpian
  await page.getByRole("navigation", { name: "Secciones de caja" }).getByRole("link", { name: "Gastos" }).click();
  await expect(page).not.toHaveURL(/cuenta=/);
  await waitForLoaded(page);
  await page.getByLabel("Buscar gasto").fill("insumos");
  await expect(page).toHaveURL(/\/caja\/gastos\?.*q=insumos/);
  await expect(page.getByRole("region", { name: "Gastos del período" })).toContainText("Total de la búsqueda");
});

test("agenda: pasar a Lista con su botón y sin filtros muestra las citas", async ({ page }) => {
  const total = (await (await page.request.get(api("/api/appointments?limit=1"))).json()).total as number;
  expect(total).toBeGreaterThan(0);
  await page.goto("/agenda");
  await waitForLoaded(page);
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page).toHaveURL(/view=lista/);
  await waitForLoaded(page);
  await expect(page.getByText("Todavía no hay citas cargadas")).toHaveCount(0);
  await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible();
});
