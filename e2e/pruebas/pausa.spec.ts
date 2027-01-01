/** La API se apaga con la web abierta, y no es lo mismo que un corte de internet del visitante. */
import { expect, test, type Page } from "@playwright/test";
import { abrir, atacar, cupos, MENSAJES, verReporte } from "./pagina.ts";

const PAUSADA = "La demo se pausó. Arriba está lo último que se leyó de tu reserva.";

/**
 * Como con el freno de gasto: el servidor contesta 404 sin permiso CORS. El navegador rechaza la
 * lectura, pero un sondeo `no-cors` sí recibe respuesta.
 */
const apagarApi = (page: Page) =>
  page.route("http://localhost:3000/**", (ruta) =>
    ruta.fulfill({
      status: 404,
      headers: { "access-control-allow-origin": "https://otro.invalid" },
      body: '{"message":"Not Found"}',
    }),
  );

const pausa = (page: Page) => page.getByRole("heading", { name: "La demo está en pausa" });

test("la API se apaga con la web abierta: al reservar sale la pausa", async ({ page }) => {
  await abrir(page);
  await apagarApi(page);

  await atacar(page, ["doble"]);

  await expect(pausa(page)).toBeFocused();
  await expect(page.getByRole("button", { name: /Reservar/ })).toHaveCount(0);
});

test("sin internet, al reservar dice que no pudo conectar", async ({ page, context }) => {
  await abrir(page);
  await context.setOffline(true);

  await atacar(page, ["doble"]);

  await expect(page.getByText("No pude conectar. Intenta de nuevo.")).toBeVisible();
  await expect(pausa(page)).toHaveCount(0);

  await context.setOffline(false);
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await verReporte(page, MENSAJES.completa);
});

test("la API se apaga con una reserva en curso: queda el último estado", async ({ page }) => {
  await abrir(page);
  await atacar(page, ["cobro"]);
  await expect(cupos(page, 9)).toBeVisible();

  await apagarApi(page);

  await expect(page.getByText(PAUSADA)).toBeVisible({ timeout: 20_000 });
  const camino = page.getByRole("region", { name: "Mira qué pasa" });
  await expect(camino.getByText("Hecho").first()).toBeVisible();
  await expect(camino.getByText("En curso")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reservar y atacar" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("sin internet con una reserva en curso, sigue al volver la red", async ({ page, context }) => {
  await abrir(page);
  await atacar(page, ["cobro"]);
  await expect(cupos(page, 9)).toBeVisible();

  await context.setOffline(true);
  // Más de lo que tarda en confirmar una pausa.
  await page.waitForTimeout(8_000);
  await expect(page.getByText(PAUSADA)).toHaveCount(0);
  await expect(pausa(page)).toHaveCount(0);
  await context.setOffline(false);

  await verReporte(page, MENSAJES.devuelto);
});

/** Lo que se usa del elemento; aquí no están los tipos del DOM. */
interface Video {
  muted: boolean;
  currentTime: number;
  duration: number;
  play(): Promise<void>;
}

test("el video de respaldo solo se pide en la pausa, y se puede reproducir", async ({ page }) => {
  const pedidos: string[] = [];
  page.on("request", (pedido) => {
    const { pathname } = new URL(pedido.url());
    if (pathname.startsWith("/demo.")) pedidos.push(pathname);
  });
  await abrir(page);
  expect(pedidos).toEqual([]);

  await apagarApi(page);
  await atacar(page, ["doble"]);
  await expect(pausa(page)).toBeVisible();
  const video = page.locator("video");
  await expect.poll(() => pedidos).toEqual(["/demo.jpg"]);

  await video.evaluate((elemento) => {
    const v = elemento as unknown as Video;
    v.muted = true;
    return v.play();
  });
  await expect
    .poll(() => video.evaluate((v) => (v as unknown as Video).currentTime))
    .toBeGreaterThan(1);
  // Con WebM disponible, la segunda fuente no se descarga.
  expect(pedidos).not.toContain("/demo.mp4");
  const duracion = await video.evaluate((v) => (v as unknown as Video).duration);
  expect(duracion).toBeGreaterThanOrEqual(30);
  expect(duracion).toBeLessThanOrEqual(45);
});
