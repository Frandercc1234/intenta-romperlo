import { setTimeout as esperar } from "node:timers/promises";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { TransactWriteCommand, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import type { Datos } from "./cliente.ts";

const REINTENTOS_POR_CONFLICTO = 3;

/** Cancelaciones que se arreglan solas: un choque con otra transacción o falta de capacidad. */
const PASAJEROS = ["TransactionConflict", "ThrottlingError", "ProvisionedThroughputExceeded"];

export class ConflictoPersistente extends Error {
  // Lambda manda este nombre como tipo de error, y el worker lo distingue por él.
  override name = "ConflictoPersistente";

  constructor() {
    super("La transacción siguió en conflicto después de los reintentos");
  }
}

/**
 * Escribe la transacción y reintenta si choca con otra o falta capacidad.
 *
 * Devuelve `null` si se escribió. Si se canceló por otro motivo, devuelve la excepción para que
 * quien llama mire qué condición falló. Si falló la condición del PRIMER elemento el resultado ya
 * está decidido y no se reintenta, así que ahí va el que identifica la escritura.
 */
export async function escribirTransaccion(
  { doc }: Datos,
  elementos: NonNullable<TransactWriteCommandInput["TransactItems"]>,
): Promise<TransactionCanceledException | null> {
  for (let reintento = 0; ; reintento++) {
    try {
      // Un comando nuevo en cada intento: así lleva otro token de idempotencia.
      await doc.send(new TransactWriteCommand({ TransactItems: elementos }));
      return null;
    } catch (error) {
      if (!(error instanceof TransactionCanceledException)) throw error;
      const razones = error.CancellationReasons ?? [];
      const decidido = razones[0]?.Code === "ConditionalCheckFailed";
      if (decidido || !razones.some((r) => PASAJEROS.includes(r.Code ?? ""))) return error;
      if (reintento === REINTENTOS_POR_CONFLICTO) throw new ConflictoPersistente();
      // Con algo de azar para que dos peticiones que chocan no vuelvan a chocar.
      await esperar(25 * (reintento + 1) + Math.random() * 25);
    }
  }
}

/** `true` si se escribió, `false` si la condición del primer elemento ya no se cumple. */
export async function escribirSi(
  datos: Datos,
  elementos: Parameters<typeof escribirTransaccion>[1],
): Promise<boolean> {
  const cancelada = await escribirTransaccion(datos, elementos);
  if (!cancelada) return true;
  if (cancelada.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") return false;
  throw cancelada;
}
