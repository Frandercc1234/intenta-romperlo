import { describe, expect, it } from "vitest";
import { crearApp } from "../src/api/app.ts";
import { crearDatos } from "../src/datos/cliente.ts";
import { ColaEnMemoria } from "../src/puertos/cola-memoria.ts";

// En AWS la consulta previa llega a la función (ruta $default). API Gateway le agrega las
// cabeceras CORS, pero el navegador además exige una respuesta 2xx.
describe("consulta previa del navegador en la API", () => {
  const app = crearApp({
    datos: crearDatos("x", "http://localhost:1"),
    cola: new ColaEnMemoria(),
    ahora: () => new Date(),
  });

  it.each(["/sesiones", "/reservas", "/reservas/abc/avisos/encender"])(
    "OPTIONS %s responde 204",
    async (ruta) => {
      const respuesta = await app.request(ruta, { method: "OPTIONS" });

      expect(respuesta.status).toBe(204);
    },
  );
});
