import { randomUUID } from "node:crypto";
import type { CodigoEvento, Evento, Paso } from "@intenta-romperlo/compartido";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { expiraEn } from "./claves.ts";
import type { Datos } from "./cliente.ts";
import { consultarReserva } from "./consultas.ts";

/**
 * El elemento de un evento, para escribirlo solo o dentro de una transacción.
 * `orden` (0 a 999) desempata los eventos de una misma transacción, que comparten fecha.
 */
export function itemEvento(
  reservaId: string,
  codigo: CodigoEvento,
  paso: Paso,
  ahora: Date,
  orden = 0,
  intento?: number,
) {
  const fecha = ahora.toISOString();
  return {
    PK: `RES#${reservaId}`,
    SK: `EVT#${fecha}#${String(orden).padStart(3, "0")}#${randomUUID()}`,
    codigo,
    paso,
    fecha,
    ...(intento === undefined ? {} : { intento }),
    expira: expiraEn(ahora),
  };
}

export async function guardarEvento(
  { doc, tabla }: Datos,
  reservaId: string,
  codigo: CodigoEvento,
  paso: Paso,
  ahora = new Date(),
  orden = 0,
  intento?: number,
): Promise<void> {
  const Item = itemEvento(reservaId, codigo, paso, ahora, orden, intento);
  await doc.send(new PutCommand({ TableName: tabla, Item }));
}

/** En orden de fecha y, dentro de la misma, de número de orden. */
export async function listarEventos(datos: Datos, reservaId: string): Promise<Evento[]> {
  const items = await consultarReserva(datos, reservaId, "EVT#");
  return items.map((item) => {
    const { codigo, paso, fecha, intento } = item as unknown as Evento;
    return { codigo, paso, fecha, ...(intento === undefined ? {} : { intento }) };
  });
}
