import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Datos } from "./cliente.ts";

/** Todos los elementos de una reserva cuya clave de orden empieza por `prefijo`. */
export async function consultarReserva(
  { doc, tabla }: Datos,
  reservaId: string,
  prefijo: string,
): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await doc.send(
      new QueryCommand({
        TableName: tabla,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefijo)",
        ExpressionAttributeValues: { ":pk": `RES#${reservaId}`, ":prefijo": prefijo },
        ExclusiveStartKey: desde,
        ConsistentRead: true,
      }),
    );
    items.push(...(pagina.Items ?? []));
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return items;
}
