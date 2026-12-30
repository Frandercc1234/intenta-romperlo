import { randomUUID } from "node:crypto";
import type { CodigoError, Paso, Reserva, Sabotaje } from "@intenta-romperlo/compartido";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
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
import { ConflictoPersistente, escribirTransaccion } from "./transaccion.ts";
import { cambioReserva } from "./transiciones.ts";

const MAX_POR_SESION = 20;
const MAX_POR_DIA = 500;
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

  let cancelada;
  try {
    cancelada = await escribirTransaccion(datos, elementos(datos.tabla, nueva, reserva, ahora));
  } catch (error) {
    if (error instanceof ConflictoPersistente) return { ok: false, error: "NO_DISPONIBLE" };
    throw error;
  }
  if (!cancelada) return { ok: true, reserva, repetida: false };

  // El orden de las razones es el de los elementos de la transacción.
  const [idempotencia, , sesion, limite] = cancelada.CancellationReasons ?? [];
  const fallo = (razon: typeof sesion) => razon?.Code === "ConditionalCheckFailed";

  if (fallo(idempotencia)) return repetida(datos, nueva, ahora);
  if (fallo(sesion)) {
    return { ok: false, error: sesion?.Item ? "LIMITE_SESION" : "SESION_NO_EXISTE" };
  }
  if (fallo(limite)) return { ok: false, error: "LIMITE_DIARIO" };
  throw cancelada;
}

/**
 * Guarda el intento más alto visto. Solo sirve para mostrarlo: si la escritura falla, se ignora
 * y el paso sigue.
 */
export async function registrarIntento(
  datos: Datos,
  reservaId: string,
  paso: Paso,
  intento: number,
): Promise<void> {
  const atributo = `pasos.${paso}.intentos`;
  const { Update } = cambioReserva(datos.tabla, reservaId, {
    poner: { [atributo]: intento },
    siMenor: { [atributo]: intento },
  });
  await datos.doc.send(new UpdateCommand(Update)).catch(() => {});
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
function elementos(tabla: string, nueva: NuevaReserva, reserva: Reserva, ahora: Date) {
  const { reservaId, sesionId } = reserva;
  return [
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
        ReturnValuesOnConditionCheckFailure: "ALL_OLD" as const,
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
  ];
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
