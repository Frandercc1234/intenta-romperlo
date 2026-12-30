/** Lo que hace y ve un visitante, por rol y texto. */
import { expect, type Page } from "@playwright/test";

/** COBRO_CAE tarda unos 21 s en terminar: tres intentos con sus esperas. */
export const PLAZO_REPORTE = 40_000;

export const SABOTAJES = {
  doble: /^Doble clic al pagar/,
  cobro: /^Tumbar el cobro/,
  avisos: /^Apagar los avisos/,
} as const;
export type Sabotaje = keyof typeof SABOTAJES;

export const MENSAJES = {
  completa: "La reserva llegó completa, con un solo cobro.",
  enEspera: "La reserva está firme. El aviso espera a que lo enciendas.",
  devuelto: "No hubo respuesta del banco. El dinero volvió y el cupo quedó libre.",
  cobroDoble: "Lo rompiste. Hubo 2 cobros.",
  sinDevolver: "Lo rompiste. 3 cobros, nada devuelto y ninguna reserva.",
} as const;

export const cupos = (page: Page, quedan: number) => page.getByText(`Quedan ${quedan} de 10 cupos`);

/** Con `prueba=1` la reserva no suma al contador público. */
export async function abrir(page: Page, consulta = "?lang=es&prueba=1") {
  await page.goto(`/${consulta}`);
  await expect(cupos(page, 10)).toBeVisible();
}

async function poner(page: Page, nombre: RegExp, marcado: boolean) {
  const llave = page.getByRole("switch", { name: nombre });
  if ((await llave.getAttribute("aria-checked")) !== String(marcado)) await llave.click();
  await expect(llave).toHaveAttribute("aria-checked", String(marcado));
}

export async function preparar(page: Page, elegidos: Sabotaje[], { defensas = true } = {}) {
  for (const [sabotaje, nombre] of Object.entries(SABOTAJES)) {
    await poner(page, nombre, elegidos.includes(sabotaje as Sabotaje));
  }
  await poner(page, /^Quitar defensas/, !defensas);
}

export async function atacar(page: Page, elegidos: Sabotaje[], opciones?: { defensas?: boolean }) {
  await preparar(page, elegidos, opciones);
  const nombre = elegidos.length ? "Reservar y atacar" : "Reservar sin atacar";
  await page.getByRole("button", { name: nombre }).click();
}

/** El mensaje está dos veces: el párrafo del reporte y el anuncio oculto para el lector. */
export async function verReporte(page: Page, mensaje: string) {
  await expect(page.getByText(mensaje, { exact: true }).and(page.locator("p"))).toBeVisible({
    timeout: PLAZO_REPORTE,
  });
}

/** Los comprobantes del banco, en orden. */
export const comprobantes = (page: Page) =>
  page.getByRole("listitem").filter({ hasText: /^(Cobro|Charge) \d/ });
