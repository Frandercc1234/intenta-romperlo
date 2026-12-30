import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it } from "vitest";
import type { Sabotaje } from "@intenta-romperlo/compartido";
import { tablaDePrueba } from "./ayudas.ts";
import {
  correr,
  cortando,
  crearMundo,
  encenderAvisos,
  foto,
  midiendoContador,
  reservar,
} from "./mundo.ts";

const datos = tablaDePrueba();

/** Corre una reserva entera cortando en el punto `corte` (0 = sin cortes). */
async function recorrido(sabotajes: Sabotaje[], lleno: boolean, corte: number) {
  const mundo = crearMundo(datos);
  const contado = await midiendoContador(datos);
  const { reservaId, sesionId } = await reservar(mundo, { sabotajes });
  if (lleno) {
    await datos.doc.send(
      new UpdateCommand({
        TableName: datos.tabla,
        Key: { PK: `SES#${sesionId}`, SK: "META" },
        UpdateExpression: "SET cuposDisponibles = :cero",
        ExpressionAttributeValues: { ":cero": 0 },
      }),
    );
  }

  const cortado = cortando(mundo, (punto) => punto === corte);
  await correr(cortado.mundo);
  if (sabotajes.includes("AVISOS_APAGADOS") && !sabotajes.includes("COBRO_CAE")) {
    await encenderAvisos(mundo, reservaId);
    await correr(cortado.mundo);
  }

  return {
    final: { ...(await foto(mundo, reservaId)), contador: await contado() },
    cortes: cortado.cuenta.cortes,
  };
}

describe("cortar el proceso antes y después de cada escritura y cada envío", () => {
  it.each([
    ["sin sabotaje", [], false],
    ["DOBLE_CLIC", ["DOBLE_CLIC"], false],
    ["COBRO_CAE", ["COBRO_CAE"], false],
    ["AVISOS_APAGADOS y encender", ["AVISOS_APAGADOS"], false],
    ["los tres", ["DOBLE_CLIC", "COBRO_CAE", "AVISOS_APAGADOS"], false],
    ["sin cupos", [], true],
  ] as [string, Sabotaje[], boolean][])(
    "%s: mismo final y cada evento de estado una sola vez",
    async (_caso, sabotajes, lleno) => {
      const { final: limpio } = await recorrido(sabotajes, lleno, 0);
      expect(limpio.auditada).toBe(true);
      expect(new Set(limpio.eventos).size).toBe(limpio.eventos.length);

      let corte = 1;
      for (; ; corte++) {
        const { final, cortes } = await recorrido(sabotajes, lleno, corte);
        if (cortes === 0) break;
        expect(final, `corte en el punto ${corte}`).toEqual(limpio);
      }
      expect(corte).toBeGreaterThan(5);
    },
    180_000,
  );
});
