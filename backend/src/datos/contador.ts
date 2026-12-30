import { GetCommand } from "@aws-sdk/lib-dynamodb";
import type { Datos } from "./cliente.ts";

export interface Contador {
  reservas: number;
  ataques: number;
  cobrosDobles: number;
  reservasPerdidas: number;
}

const CLAVE = { PK: "GLOBAL", SK: "CONTADOR" };

export async function leerContador({ doc, tabla }: Datos): Promise<Contador> {
  const { Item } = await doc.send(
    new GetCommand({ TableName: tabla, Key: CLAVE, ConsistentRead: true }),
  );
  const { reservas = 0, ataques = 0, cobrosDobles = 0, reservasPerdidas = 0 } = Item ?? {};
  return { reservas, ataques, cobrosDobles, reservasPerdidas };
}

/** El elemento de transacción que suma al contador público. No vence. */
export function sumaContador(tabla: string, suma: Contador) {
  return {
    Update: {
      TableName: tabla,
      Key: CLAVE,
      UpdateExpression:
        "ADD reservas :reservas, ataques :ataques, cobrosDobles :dobles, reservasPerdidas :perdidas",
      ExpressionAttributeValues: {
        ":reservas": suma.reservas,
        ":ataques": suma.ataques,
        ":dobles": suma.cobrosDobles,
        ":perdidas": suma.reservasPerdidas,
      },
    },
  };
}
