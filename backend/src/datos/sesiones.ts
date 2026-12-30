import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { claveSesion, expiraEn } from "./claves.ts";
import type { Datos } from "./cliente.ts";

export interface Sesion {
  sesionId: string;
  cuposDisponibles: number;
  reservasCreadas: number;
  creadaEn: string;
}

export async function crearSesion({ doc, tabla }: Datos, ahora = new Date()): Promise<Sesion> {
  const sesion: Sesion = {
    sesionId: randomUUID(),
    cuposDisponibles: 10,
    reservasCreadas: 0,
    creadaEn: ahora.toISOString(),
  };
  const { sesionId, ...atributos } = sesion;
  await doc.send(
    new PutCommand({
      TableName: tabla,
      Item: { ...claveSesion(sesionId), ...atributos, expira: expiraEn(ahora) },
    }),
  );
  return sesion;
}

export async function leerSesion({ doc, tabla }: Datos, sesionId: string): Promise<Sesion | null> {
  const { Item } = await doc.send(
    new GetCommand({ TableName: tabla, Key: claveSesion(sesionId), ConsistentRead: true }),
  );
  if (!Item) return null;
  const { cuposDisponibles, reservasCreadas, creadaEn } = Item as Sesion;
  return { sesionId, cuposDisponibles, reservasCreadas, creadaEn };
}
