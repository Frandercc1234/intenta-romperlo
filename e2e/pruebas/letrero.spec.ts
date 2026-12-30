/**
 * El letrero es uno solo para toda la demo. Las demás pruebas reservan con `prueba=1` o sin
 * defensas; esta es la única que lo mueve, y el candado evita que escritorio y móvil se crucen.
 */
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { expect, test as base, type Page } from "@playwright/test";
import { abrir, atacar, MENSAJES, verReporte } from "./pagina.ts";

/** Lo que puede esperar un proyecto a que el otro termine con el letrero. */
const PLAZO_CANDADO_MS = 120_000;

const test = base.extend<{ candado: void }>({
  candado: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, testInfo) => {
      // Playwright vacía esta carpeta al empezar: no quedan candados de una corrida cortada.
      const { outputDir } = testInfo.project;
      const candado = join(outputDir, "candado-letrero");
      await mkdir(outputDir, { recursive: true });
      const tomar = () =>
        mkdir(candado).then(
          () => true,
          () => false,
        );
      await expect.poll(tomar, { timeout: PLAZO_CANDADO_MS, intervals: [500] }).toBe(true);
      await use();
      await rm(candado, { recursive: true });
    },
    { auto: true, timeout: PLAZO_CANDADO_MS },
  ],
});

/** Los ataques y las reservas que dice el letrero, apenas llegan de la API. */
async function cifras(page: Page) {
  const fila = page.getByRole("banner").getByRole("listitem").first();
  await expect(fila).toHaveText(/^\d/);
  const [ataques, reservas] = (await fila.innerText()).match(/\d+/g)!.map(Number);
  return { ataques: ataques!, reservas: reservas! };
}

const letrero = (page: Page) => page.getByRole("banner").getByRole("listitem").first();

test("con defensas mueve el letrero y sin defensas no", async ({ page }) => {
  await abrir(page, "?lang=es");
  const antes = await cifras(page);

  await atacar(page, ["doble"]);
  await verReporte(page, MENSAJES.completa);

  const despues = { ataques: antes.ataques + 1, reservas: antes.reservas + 1 };
  const texto = new RegExp(`^${despues.ataques}\\s*ataques? en ${despues.reservas} `);
  await expect(letrero(page)).toHaveText(texto);

  await atacar(page, ["doble"], { defensas: false });
  await verReporte(page, MENSAJES.cobroDoble);
  // El contador se escribe junto con el reporte: al recargar ya se vería el cambio.
  await page.reload();

  expect(await cifras(page)).toEqual(despues);
});
