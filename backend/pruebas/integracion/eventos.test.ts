import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { guardarEvento, listarEventos } from "../../src/datos/eventos.ts";
import { tablaDePrueba } from "./ayudas.ts";

const datos = tablaDePrueba();

describe("eventos del mismo milisegundo", () => {
  it("se listan en el número de orden con que se crearon", async () => {
    const reservaId = randomUUID();
    const ahora = new Date("2026-12-30T10:00:00.000Z");
    const codigos = [
      "RESERVA_CREADA",
      "CUPO_APARTADO",
      "COBRO_HECHO",
      "COBRO_SIN_RESPUESTA",
      "COMPENSACION_INICIADA",
      "DINERO_DEVUELTO",
      "CUPO_LIBERADO",
      "GUIA_CONFIRMADO",
      "AVISO_FALLO",
      "AVISO_EN_ESPERA",
      "AVISOS_ENCENDIDOS",
      "AVISO_ENVIADO",
    ] as const;

    // Se guardan al revés y con órdenes de dos cifras, para que no salgan bien por casualidad.
    for (const [orden, codigo] of [...codigos.entries()].reverse()) {
      await guardarEvento(datos, reservaId, codigo, "cupo", ahora, orden);
    }

    expect((await listarEventos(datos, reservaId)).map((e) => e.codigo)).toEqual(codigos);
  });
});
