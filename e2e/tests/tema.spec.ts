import { expect, test } from "@playwright/test";
import { waitForLoaded } from "./helpers.js";

/** Tema oscuro: sigue al sistema por defecto, se puede elegir y la elección se guarda. */

test("por defecto sigue al sistema; la elección se guarda y gana al sistema", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/agenda");
  await waitForLoaded(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  const tema = page.getByRole("group", { name: "Tema de la pantalla" });
  await expect(tema.getByRole("button", { name: "Tema sistema" })).toHaveAttribute("aria-pressed", "true");

  // el sistema cambia de noche a día: la app lo sigue sin recargar
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveAttribute("data-theme", "light");

  // elegir Oscuro gana aunque el sistema esté en claro, y queda guardado
  await tema.getByRole("button", { name: "Tema oscuro" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(tema.getByRole("button", { name: "Tema oscuro" })).toHaveAttribute("aria-pressed", "true");

  // los colores salen de los tokens del tema: el fondo es oscuro
  const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(fondo).toBe("rgb(20, 16, 18)");

  await tema.getByRole("button", { name: "Tema sistema" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("sin destello: el tema está puesto antes de que cargue la app", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("bc-theme", "dark"));
  // al llegar el HTML (antes del JS de la app) el script de index.html ya lo aplicó
  await page.goto("/agenda", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
