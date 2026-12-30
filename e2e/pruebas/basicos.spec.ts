/** Sin sabotaje y cada sabotaje con defensas. También corren contra producción. */
import { expect, test } from "@playwright/test";
import { abrir, atacar, comprobantes, cupos, MENSAJES, verReporte } from "./pagina.ts";

test.beforeEach(async ({ page }) => abrir(page));

test("sin sabotaje: reserva completa con un cobro", async ({ page }) => {
  await atacar(page, []);

  await verReporte(page, MENSAJES.completa);
  await expect(comprobantes(page)).toHaveText([/Cobrado/]);
  await expect(cupos(page, 9)).toBeVisible();
});

test("doble clic: llega dos veces y se cobra una", async ({ page }) => {
  await atacar(page, ["doble"]);

  await verReporte(page, MENSAJES.completa);
  await expect(comprobantes(page)).toHaveText([/Cobrado/]);
  await page.getByText("Ver el registro completo").click();
  await expect(page.getByText("Llegó la misma compra otra vez.").first()).toBeVisible();
});

test("cobro sin respuesta: devuelve el dinero y libera el cupo", async ({ page }) => {
  await atacar(page, ["cobro"]);

  // Primero se aparta el cupo y, al deshacer, vuelve.
  await expect(cupos(page, 9)).toBeVisible();
  await verReporte(page, MENSAJES.devuelto);
  await expect(comprobantes(page)).toHaveText([/Devuelto/]);
  await expect(cupos(page, 10)).toBeVisible();
});

test("avisos apagados: la reserva queda firme y el aviso espera", async ({ page }) => {
  await atacar(page, ["avisos"]);

  await verReporte(page, MENSAJES.enEspera);
  await expect(page.getByRole("button", { name: "Encender avisos" })).toBeVisible();
});
