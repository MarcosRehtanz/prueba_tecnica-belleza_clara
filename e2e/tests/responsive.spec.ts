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

  test("el menú y las pestañas de Caja entran completos (sin opciones ocultas a la derecha)", async ({ page }) => {
    await page.goto("/caja/gastos");
    await waitForLoaded(page);
    for (const nav of ["Principal", "Secciones de caja"]) {
      const links = page.getByRole("navigation", { name: nav }).getByRole("link");
      for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
    }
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
