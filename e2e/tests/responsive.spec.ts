import { expect, test } from "@playwright/test";
import { waitForLoaded } from "./helpers.js";

/** Responsive: celular angosto (320 px) y calendario con scroll lateral. */

test.describe("celular de 320 px", () => {
  test.use({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });

  test("ninguna pantalla se desplaza de costado (salvo los contenedores pensados para eso)", async ({ page }) => {
    for (const ruta of ["/agenda", "/agenda?view=lista", "/servicios", "/empleadas", "/clientas", "/caja", "/caja/cuentas", "/caja/gastos", "/caja/comisiones"]) {
      await page.goto(ruta);
      await waitForLoaded(page);
      const { scroll, client } = await page.evaluate(() => {
        const main = document.querySelector("main");
        return { scroll: main?.scrollWidth ?? 0, client: main?.clientWidth ?? 0 };
      });
      expect(scroll, `${ruta}: el contenido se pasa ${scroll - client}px`).toBeLessThanOrEqual(client);
    }
  });

  test("menú hamburguesa: se desliza con los 5 destinos y el tema; Escape cierra y devuelve el foco", async ({ page }) => {
    await page.goto("/caja/gastos");
    await waitForLoaded(page);
    // las pestañas de Caja entran completas
    for (const link of await page.getByRole("navigation", { name: "Secciones de caja" }).getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 });

    const abrir = page.getByRole("button", { name: "Abrir el menú" });
    await abrir.click();
    const menu = page.getByRole("dialog", { name: "Menú" });
    await expect(menu).toBeVisible();
    for (const link of await menu.getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole("group", { name: "Tema de la pantalla" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(abrir).toBeFocused();

    // elegir un destino navega, cierra el menú y lleva el foco al título
    await abrir.click();
    await page.getByRole("dialog", { name: "Menú" }).getByRole("link", { name: "Clientas" }).click();
    await expect(page).toHaveURL(/\/clientas/);
    await expect(page.getByRole("dialog", { name: "Menú" })).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Clientas" })).toBeFocused();
  });
});

test("calendario: con scroll lateral la columna de horarios queda fija (como la fila de días)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/agenda");
  await waitForLoaded(page);
  const grilla = page.getByRole("region", { name: "Agenda semanal" });
  await grilla.evaluate((el) => { el.scrollLeft = 300; el.scrollTop = 150; });
  const pos = await page.evaluate(() => {
    const wrap = document.querySelector('section[aria-label="Agenda semanal"]')?.getBoundingClientRect();
    const hora = document.querySelector('[role="rowheader"]')?.getBoundingClientRect();
    const dia = document.querySelectorAll('[role="columnheader"]')[1]?.getBoundingClientRect();
    return { wrapLeft: wrap?.left ?? 0, wrapTop: wrap?.top ?? 0, horaLeft: hora?.left ?? -1, diaTop: dia?.top ?? -1 };
  });
  expect(Math.abs(pos.horaLeft - pos.wrapLeft)).toBeLessThanOrEqual(2); // la hora sigue pegada a la izquierda
  expect(Math.abs(pos.diaTop - pos.wrapTop)).toBeLessThanOrEqual(2); // los días siguen pegados arriba
});

test("tablet (768 px): columna de íconos con nombre accesible; expandir abre el menú completo con el tema", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/agenda");
  await waitForLoaded(page);
  const columna = page.getByRole("navigation", { name: "Principal" });
  for (const nombre of ["Agenda", "Servicios", "Empleadas", "Clientas", "Caja"]) await expect(columna.getByRole("link", { name: nombre })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("group", { name: "Tema de la pantalla" })).toBeHidden(); // el tema está en el menú expandido
  await page.getByRole("button", { name: "Expandir el menú" }).click();
  const menu = page.getByRole("dialog", { name: "Menú" });
  await expect(menu.getByRole("link", { name: "Caja" })).toBeVisible();
  await menu.getByRole("button", { name: "Tema oscuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
