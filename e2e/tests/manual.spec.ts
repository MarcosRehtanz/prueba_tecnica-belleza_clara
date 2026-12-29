import { expect, test } from "@playwright/test";
import { MANUAL_PAGINAS, MANUAL_PDF, type ManualSeccion } from "../../apps/web/src/manual/paginas.js";
import { api, waitForLoaded } from "./helpers.js";

/** Manual en PDF: cada pantalla enlaza su sección y el menú lo deja descargar. */

const PANTALLAS: Array<[ruta: string, seccion: ManualSeccion]> = [
  ["/agenda", "agenda"],
  ["/agenda/nueva", "agendar"],
  ["/servicios", "catalogo"],
  ["/empleadas", "catalogo"],
  ["/clientas", "clientas"],
  ["/caja", "caja-resumen"],
  ["/caja/cuentas", "caja-cuentas"],
  ["/caja/gastos", "caja-gastos"],
  ["/caja/comisiones", "caja-comisiones"],
];

test("cada pantalla enlaza su sección del manual", async ({ page }) => {
  for (const [ruta, seccion] of PANTALLAS) {
    await page.goto(ruta);
    await waitForLoaded(page);
    const enlace = page.getByRole("link", { name: /Ver esta pantalla en el manual/ });
    await expect(enlace, ruta).toHaveAttribute("href", `${MANUAL_PDF}#page=${MANUAL_PAGINAS[seccion]}`);
    await expect(enlace).toHaveAttribute("target", "_blank");
  }
  // fichas: la de una cita y la de una clienta
  const cita = ((await (await page.request.get(api("/api/appointments?limit=1"))).json()) as { items: Array<{ id: string; clientId: string }> }).items[0];
  expect(cita).toBeDefined();
  for (const [ruta, seccion] of [[`/agenda/cita/${cita?.id}`, "completar"], [`/clientas/${cita?.clientId}`, "clientas"]] as const) {
    await page.goto(ruta);
    await waitForLoaded(page);
    await expect(page.getByRole("link", { name: /Ver esta pantalla en el manual/ }), ruta).toHaveAttribute("href", `${MANUAL_PDF}#page=${MANUAL_PAGINAS[seccion]}`);
  }
});

test("el manual se descarga desde el menú (escritorio y celular)", async ({ page }) => {
  const pdf = await page.request.get(MANUAL_PDF);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await page.goto("/agenda");
  await waitForLoaded(page);
  const descarga = page.getByRole("complementary").getByRole("link", { name: /Descargar manual/ });
  await expect(descarga).toHaveAttribute("href", MANUAL_PDF);
  await expect(descarga).toHaveAttribute("download", /\.pdf$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Abrir el menú" }).click();
  await expect(page.getByRole("dialog", { name: "Menú" }).getByRole("link", { name: /Descargar manual/ })).toHaveAttribute("href", MANUAL_PDF);
});
