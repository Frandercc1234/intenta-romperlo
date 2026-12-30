import { randomUUID } from "node:crypto";
import type { CodigoEvento, Evento, Paso } from "@intenta-romperlo/compartido";
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { expiraEn } from "./claves.ts";
import type { Datos } from "./cliente.ts";

/** El elemento de un evento, para escribirlo solo o dentro de una transacción. */
export function itemEvento(reservaId: string, codigo: CodigoEvento, paso: Paso, ahora: Date) {
  const fecha = ahora.toISOString();
  return {
    PK: `RES#${reservaId}`,
    SK: `EVT#${fecha}#${randomUUID()}`,
    codigo,
    paso,
    fecha,
    expira: expiraEn(ahora),
  };
}

export async function guardarEvento(
  { doc, tabla }: Datos,
  reservaId: string,
  codigo: CodigoEvento,
  paso: Paso,
  ahora = new Date(),
): Promise<void> {
  const Item = itemEvento(reservaId, codigo, paso, ahora);
  await doc.send(new PutCommand({ TableName: tabla, Item }));
}

/** En orden de fecha: la clave de orden empieza por ella. */
export async function listarEventos({ doc, tabla }: Datos, reservaId: string): Promise<Evento[]> {
  const eventos: Evento[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await doc.send(
      new QueryCommand({
        TableName: tabla,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :evt)",
        ExpressionAttributeValues: { ":pk": `RES#${reservaId}`, ":evt": "EVT#" },
        ExclusiveStartKey: desde,
        ConsistentRead: true,
      }),
    );
    for (const item of pagina.Items ?? []) {
      const { codigo, paso, fecha, intento } = item as Evento;
      eventos.push({ codigo, paso, fecha, ...(intento === undefined ? {} : { intento }) });
    }
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return eventos;
}
