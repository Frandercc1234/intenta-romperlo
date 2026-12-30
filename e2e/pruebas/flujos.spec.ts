/** Sin defensas, comparación, avisos, enlace preparado y recarga. */
import { expect, test } from "@playwright/test";
import { abrir, atacar, comprobantes, cupos, MENSAJES, verReporte } from "./pagina.ts";

test("cobro sin defensas, y repetido con defensas: la comparación", async ({ page }) => {
  await abrir(page);
  await atacar(page, ["cobro"], { defensas: false });
  await verReporte(page, MENSAJES.sinDevolver);
  await expect(comprobantes(page)).toHaveText([/Sin devolver/, /Sin devolver/, /Sin devolver/]);

  await page.getByRole("button", { name: "Encender defensas y repetir" }).click();

  await verReporte(page, MENSAJES.devuelto);
  const tabla = page.getByRole("table", { name: "El mismo ataque, dos resultados" });
  const fila = (nombre: string) =>
    tabla.getByRole("row").filter({ has: page.getByRole("rowheader", { name: nombre }) });
  await expect(fila("Cobros").getByRole("cell")).toHaveText(["3", "1"]);
  await expect(fila("Devueltos").getByRole("cell")).toHaveText(["0", "1"]);
  await expect(fila("Reserva").getByRole("cell")).toHaveText(["Perdida", "Cancelada sin costo"]);
});

test("doble clic sin defensas: dos cobros y el segundo está de más", async ({ page }) => {
  await abrir(page);
  await atacar(page, ["doble"], { defensas: false });

  await verReporte(page, MENSAJES.cobroDoble);
  await expect(comprobantes(page)).toHaveText([/Cobrado/, /De más/]);
});

test("encender los avisos después del reporte", async ({ page }) => {
  await abrir(page);
  await atacar(page, ["avisos"]);
  await verReporte(page, MENSAJES.enEspera);

  await page.getByRole("button", { name: "Encender avisos" }).click();

  await verReporte(page, MENSAJES.completa);
  await expect(page.getByRole("button", { name: "Encender avisos" })).toBeHidden();
});

test("el enlace preparado no reserva solo, y un clic lanza ese ataque", async ({ page }) => {
  const reservas: unknown[] = [];
  page.on("request", (pedido) => {
    if (pedido.method() === "POST" && new URL(pedido.url()).pathname === "/reservas") {
      reservas.push(pedido.postDataJSON());
    }
  });
  await abrir(page, "?ataque=cobro&defensas=no&lang=es");
  await expect(page.getByText("El ataque está listo. Pulsa Reservar y atacar.")).toBeVisible();
  expect(reservas).toEqual([]);

  await page.getByRole("button", { name: "Reservar y atacar" }).click();

  await verReporte(page, MENSAJES.sinDevolver);
  expect(reservas).toEqual([
    expect.objectContaining({ sabotajes: ["COBRO_CAE"], defensas: false }),
  ]);
});

test("al recargar siguen la sesión y sus cupos", async ({ page }) => {
  await abrir(page);
  await atacar(page, []);
  await verReporte(page, MENSAJES.completa);
  await expect(cupos(page, 9)).toBeVisible();
  const sesionesNuevas: string[] = [];
  page.on("request", (pedido) => {
    if (pedido.method() === "POST" && pedido.url().endsWith("/sesiones")) {
      sesionesNuevas.push(pedido.url());
    }
  });

  await page.reload();

  await expect(cupos(page, 9)).toBeVisible();
  expect(sesionesNuevas).toEqual([]);
});
