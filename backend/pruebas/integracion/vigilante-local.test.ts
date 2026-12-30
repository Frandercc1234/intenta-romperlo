import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { crearReserva, leerReserva } from "../../src/datos/reservas.ts";
import { crearSesion } from "../../src/datos/sesiones.ts";
import { crearLocal } from "../../src/local/servidor.ts";
import { handler } from "../../src/vigilante/handler.ts";
import { tablaDePrueba } from "./ayudas.ts";

const datos = tablaDePrueba();

async function atascada(haceMinutos: number) {
  const { sesionId } = await crearSesion(datos);
  const nueva = { sesionId, clave: randomUUID(), sabotajes: [], defensas: true, prueba: true };
  const creada = await crearReserva(datos, nueva, new Date(Date.now() - haceMinutos * 60_000));
  if (!creada.ok) throw new Error(creada.error);
  return creada.reserva.reservaId;
}

describe("modo local", () => {
  it("vigilar retoma una reserva que quedó a medias", async () => {
    const reservaId = await atascada(10);
    const local = crearLocal(datos, "http://localhost:5173");

    await local.vigilar();

    await expect
      .poll(async () => (await leerReserva(datos, reservaId))?.auditada, { timeout: 20_000 })
      .toBe(true);
    local.cola.detener();
  });
});

describe("handler de la Lambda vigilante", () => {
  it("corre con las variables del entorno", async () => {
    // Más de 6 horas: la cierra sin usar la cola, que aquí no existe.
    const reservaId = await atascada(7 * 60);
    process.env.TABLA = datos.tabla;
    process.env.COLA_URL = "http://localhost:1/cola";
    process.env.DYNAMODB_ENDPOINT ||= "http://localhost:8000";

    await expect(handler()).resolves.toBeUndefined();
    expect(await leerReserva(datos, reservaId)).toMatchObject({ auditada: true });
  });
});
