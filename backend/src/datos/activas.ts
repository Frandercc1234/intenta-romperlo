import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Datos } from "./cliente.ts";

/**
 * Las reservas sin cerrar creadas antes de `limite`, página por página. Sale del índice `GSI1`,
 * que puede venir atrasado: hay que leer cada reserva antes de actuar.
 */
export async function* activasAntesDe({ doc, tabla }: Datos, limite: Date) {
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await doc.send(
      new QueryCommand({
        TableName: tabla,
        IndexName: "GSI1",
        KeyConditionExpression: "activa = :si AND creadaEn < :limite",
        ExpressionAttributeValues: { ":si": "1", ":limite": limite.toISOString() },
        ExclusiveStartKey: desde,
      }),
    );
    yield (pagina.Items ?? []).map((item) => String(item.PK).slice("RES#".length));
    desde = pagina.LastEvaluatedKey;
  } while (desde);
}
