import { randomUUID } from "node:crypto";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { ScanCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll } from "vitest";
import { crearDatos, type Datos } from "../../src/datos/cliente.ts";
import { borrarTabla, crearTabla } from "../../src/datos/tabla.ts";

/** Una tabla propia por archivo de pruebas, borrada al final. */
export function tablaDePrueba(): Datos {
  const endpoint = process.env.DYNAMODB_ENDPOINT || "http://localhost:8000";
  const datos = crearDatos(`prueba-${randomUUID()}`, endpoint);
  beforeAll(() => crearTabla(datos));
  afterAll(() => borrarTabla(datos));
  return datos;
}

/** Todo lo que hay en la tabla, ordenado, para comparar antes y después. */
export async function contenido({ doc, tabla }: Datos) {
  const items: Record<string, unknown>[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await doc.send(
      new ScanCommand({ TableName: tabla, ExclusiveStartKey: desde, ConsistentRead: true }),
    );
    items.push(...(pagina.Items ?? []));
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return items.sort((a, b) => `${a.PK}|${a.SK}`.localeCompare(`${b.PK}|${b.SK}`));
}

/** Posición de cada elemento en la transacción de crear reserva. */
export const EN = { idempotencia: 0, reserva: 1, sesion: 2, limite: 3, evento: 4 } as const;

/**
 * DynamoDB Local no produce TransactionConflict. Este cliente lo simula en las primeras
 * transacciones: cada entrada de `intentos` son los códigos de una transacción cancelada.
 */
export function conCancelaciones(datos: Datos, intentos: Record<number, string>[]) {
  const cuenta = { transacciones: 0 };
  const doc = Object.create(datos.doc) as Datos["doc"];
  doc.send = (async (comando: Parameters<Datos["doc"]["send"]>[0]) => {
    if (comando instanceof TransactWriteCommand) {
      const codigos = intentos[cuenta.transacciones++];
      if (codigos) {
        throw new TransactionCanceledException({
          message: "simulada",
          $metadata: {},
          CancellationReasons: [0, 1, 2, 3, 4].map((i) => ({ Code: codigos[i] ?? "None" })),
        });
      }
    }
    return datos.doc.send(comando);
  }) as Datos["doc"]["send"];
  return { datos: { ...datos, doc }, cuenta };
}

/**
 * Solo para pruebas: un cliente con la defensa rota, que quita la condición "si no existe" de
 * las transacciones. Sirve para demostrar que el daño se ve en los movimientos.
 */
export function sinCondicionSiNoExiste(datos: Datos): Datos {
  return interceptando(datos, (comando) => {
    for (const elemento of comando.input.TransactItems ?? []) {
      if (elemento.Put?.ConditionExpression === "attribute_not_exists(PK)") {
        delete elemento.Put.ConditionExpression;
      }
    }
  });
}

/** Un cliente que llama a `antes` justo antes de enviar cada transacción. */
export function interceptando(
  datos: Datos,
  antes: (comando: TransactWriteCommand) => unknown,
): Datos {
  const doc = Object.create(datos.doc) as Datos["doc"];
  doc.send = (async (comando: Parameters<Datos["doc"]["send"]>[0]) => {
    if (comando instanceof TransactWriteCommand) await antes(comando);
    return datos.doc.send(comando);
  }) as Datos["doc"]["send"];
  return { ...datos, doc };
}
