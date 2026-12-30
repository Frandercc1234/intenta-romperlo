import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import type { CodigoError, Reserva, Sabotaje } from "@intenta-romperlo/compartido";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import {
  claveIdempotencia,
  claveLimite,
  claveReserva,
  claveSesion,
  DIA_EN_SEGUNDOS,
  expiraEn,
} from "./claves.ts";
import type { Datos } from "./cliente.ts";
import { guardarEvento, itemEvento } from "./eventos.ts";

const MAX_POR_SESION = 20;
const MAX_POR_DIA = 500;
const REINTENTOS_POR_CONFLICTO = 3;
const MONTO = 85;

export interface NuevaReserva {
  sesionId: string;
  clave: string;
  sabotajes: Sabotaje[];
  defensas: boolean;
  prueba: boolean;
}

export type ResultadoCrear =
  { ok: true; reserva: Reserva; repetida: boolean } | { ok: false; error: CodigoError };

export async function crearReserva(
  datos: Datos,
  nueva: NuevaReserva,
  ahora = new Date(),
): Promise<ResultadoCrear> {
  const reserva = reservaInicial(nueva, ahora);

  for (let reintento = 0; ; reintento++) {
    try {
      await datos.doc.send(transaccion(datos.tabla, nueva, reserva, ahora));
      return { ok: true, reserva, repetida: false };
    } catch (error) {
      if (!(error instanceof TransactionCanceledException)) throw error;

      // El orden de las razones es el de los elementos de la transacción.
      const razones = error.CancellationReasons ?? [];
      const [idempotencia, , sesion, limite] = razones;
      const fallo = (razon: typeof sesion) => razon?.Code === "ConditionalCheckFailed";

      if (fallo(idempotencia)) return repetida(datos, nueva, ahora);
      // Con un conflicto no se sabe el resultado: se reintenta antes de mirar los límites.
      if (razones.some((r) => r.Code === "TransactionConflict")) {
        if (reintento === REINTENTOS_POR_CONFLICTO) return { ok: false, error: "NO_DISPONIBLE" };
        // Con algo de azar para que dos peticiones que chocan no vuelvan a chocar.
        await esperar(25 * (reintento + 1) + Math.random() * 25);
        continue;
      }
      if (fallo(sesion)) {
        return { ok: false, error: sesion?.Item ? "LIMITE_SESION" : "SESION_NO_EXISTE" };
      }
      if (fallo(limite)) return { ok: false, error: "LIMITE_DIARIO" };
      throw error;
    }
  }
}

export async function leerReserva(
  { doc, tabla }: Datos,
  reservaId: string,
): Promise<Reserva | null> {
  const { Item } = await doc.send(
    new GetCommand({ TableName: tabla, Key: claveReserva(reservaId), ConsistentRead: true }),
  );
  if (!Item) return null;
  delete Item.PK;
  delete Item.SK;
  return Item as Reserva;
}

function reservaInicial(nueva: NuevaReserva, ahora: Date): Reserva {
  const pendiente = () => ({ estado: "PENDIENTE" as const, intentos: 0 });
  return {
    reservaId: randomUUID(),
    sesionId: nueva.sesionId,
    estado: "EN_PROCESO",
    sabotajes: nueva.sabotajes,
    defensas: nueva.defensas,
    avisosApagados: nueva.sabotajes.includes("AVISOS_APAGADOS"),
    prueba: nueva.prueba,
    pasos: { cupo: pendiente(), cobro: pendiente(), guia: pendiente(), aviso: pendiente() },
    monto: MONTO,
    creadaEn: ahora.toISOString(),
    activa: "1",
    expira: expiraEn(ahora),
  };
}

/** El orden de los cinco elementos es fijo: de él dependen las razones de cancelación. */
function transaccion(tabla: string, nueva: NuevaReserva, reserva: Reserva, ahora: Date) {
  const { reservaId, sesionId } = reserva;
  return new TransactWriteCommand({
    TransactItems: [
      {
        Put: {
          TableName: tabla,
          Item: {
            ...claveIdempotencia(sesionId, nueva.clave),
            reservaId,
            expira: reserva.expira,
          },
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
      {
        Put: {
          TableName: tabla,
          Item: { ...claveReserva(reservaId), ...reserva },
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
      {
        Update: {
          TableName: tabla,
          Key: claveSesion(sesionId),
          UpdateExpression: "ADD reservasCreadas :uno",
          ConditionExpression: "attribute_exists(PK) AND reservasCreadas < :max",
          ExpressionAttributeValues: { ":uno": 1, ":max": MAX_POR_SESION },
          ReturnValuesOnConditionCheckFailure: "ALL_OLD",
        },
      },
      {
        Update: {
          TableName: tabla,
          Key: claveLimite(ahora),
          UpdateExpression: "ADD #total :uno SET expira = if_not_exists(expira, :expira)",
          ConditionExpression: "attribute_not_exists(#total) OR #total < :max",
          ExpressionAttributeNames: { "#total": "total" },
          ExpressionAttributeValues: {
            ":uno": 1,
            ":max": MAX_POR_DIA,
            ":expira": expiraEn(ahora, 2 * DIA_EN_SEGUNDOS),
          },
        },
      },
      { Put: { TableName: tabla, Item: itemEvento(reservaId, "RESERVA_CREADA", "cupo", ahora) } },
    ],
  });
}

async function repetida(datos: Datos, nueva: NuevaReserva, ahora: Date): Promise<ResultadoCrear> {
  const { Item } = await datos.doc.send(
    new GetCommand({
      TableName: datos.tabla,
      Key: claveIdempotencia(nueva.sesionId, nueva.clave),
      ConsistentRead: true,
    }),
  );
  const reserva = Item && (await leerReserva(datos, Item.reservaId as string));
  if (!reserva) throw new Error("Hay clave de idempotencia pero no su reserva");

  await guardarEvento(datos, reserva.reservaId, "PETICION_REPETIDA", "cupo", ahora);
  return { ok: true, reserva, repetida: true };
}
