/** Idioma, teclado, API apagada y accesibilidad. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrir, atacar, cupos, MENSAJES, PLAZO_REPORTE, verReporte } from "./pagina.ts";

test("cambiar de idioma traduce la página y el reporte, y se conserva", async ({ page }) => {
  await page.goto("/?prueba=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Try to break it");
  await page.getByRole("button", { name: "Book and attack" }).click();
  const reporte = (texto: string) => page.getByText(texto, { exact: true }).and(page.locator("p"));
  await expect(reporte("The booking went through, with a single charge.")).toBeVisible({
    timeout: PLAZO_REPORTE,
  });

  await page.getByRole("button", { name: "ES", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Intenta romperlo");
  await expect(reporte(MENSAJES.completa)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page).toHaveURL(/lang=es/);
  await page.goto("/?prueba=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Intenta romperlo");
});

async function tabularHasta(page: Page, destino: Locator) {
  for (let pulsacion = 0; pulsacion < 40; pulsacion++) {
    await page.keyboard.press("Tab");
    if (await destino.and(page.locator(":focus")).count()) return;
  }
  throw new Error(`El teclado no llegó a ${destino}`);
}

test("se puede usar solo con el teclado", async ({ page }) => {
  await abrir(page);
  const doble = page.getByRole("switch", { name: /^Doble clic al pagar/ });
  const avisos = page.getByRole("switch", { name: /^Apagar los avisos/ });

  await tabularHasta(page, doble);
  await page.keyboard.press("Space");
  await expect(doble).toHaveAttribute("aria-checked", "false");
  await tabularHasta(page, avisos);
  await page.keyboard.press("Enter");
  await expect(avisos).toHaveAttribute("aria-checked", "true");
  await tabularHasta(page, page.getByRole("button", { name: "Reservar y atacar" }));
  await page.keyboard.press("Enter");
  await verReporte(page, MENSAJES.enEspera);
  await tabularHasta(page, page.getByRole("button", { name: "Encender avisos" }));
  await page.keyboard.press("Enter");

  await verReporte(page, MENSAJES.completa);
  // El botón desapareció: el foco queda cerca y no vuelve al inicio de la página.
  await expect(page.getByRole("region", { name: "Mira qué pasa" })).toBeFocused();
  await tabularHasta(page, page.getByRole("button", { name: "Ver qué pasa sin defensas" }));
});

test("con la API apagada sale la pausa", async ({ page }) => {
  await page.route("http://localhost:3000/**", (ruta) => ruta.abort());
  await page.goto("/?lang=es");

  await expect(page.getByRole("heading", { name: "La demo está en pausa por hoy" })).toBeVisible();
  await expect(page.getByText("No se puede reservar en este momento.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Reservar/ })).toHaveCount(0);
  // Sin cifras no hay letrero: no se inventa ninguna.
  await expect(page.getByRole("banner").getByRole("listitem")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Cómo se defiende" })).toBeVisible();
});

async function sinFallosDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
}

test.describe("accesibilidad", () => {
  // Sin animaciones, axe mide los colores finales.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("al inicio, en el reporte y en la comparación", async ({ page }) => {
    await abrir(page);
    await sinFallosDeAccesibilidad(page);

    await atacar(page, ["avisos"], { defensas: false });
    await expect(page.getByRole("button", { name: "Encender defensas y repetir" })).toBeVisible({
      timeout: PLAZO_REPORTE,
    });
    await sinFallosDeAccesibilidad(page);

    await page.getByRole("button", { name: "Encender defensas y repetir" }).click();
    await expect(page.getByRole("table")).toBeVisible({ timeout: PLAZO_REPORTE });
    await expect(cupos(page, 8)).toBeVisible();
    await sinFallosDeAccesibilidad(page);
  });

  test("en pausa", async ({ page }) => {
    await page.route("http://localhost:3000/**", (ruta) => ruta.abort());
    await page.goto("/?lang=es");
    await expect(
      page.getByRole("heading", { name: "La demo está en pausa por hoy" }),
    ).toBeVisible();

    await sinFallosDeAccesibilidad(page);
  });
});
