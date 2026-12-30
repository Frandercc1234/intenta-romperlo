import type { Cobro, TipoMovimiento } from "@intenta-romperlo/compartido";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { claveCobro, expiraEn, reservaDeCobro } from "./claves.ts";
import type { Datos } from "./cliente.ts";
import { itemMovimiento } from "./movimientos.ts";
import { escribirTransaccion } from "./transaccion.ts";

export async function leerCobro({ doc, tabla }: Datos, clave: string): Promise<Cobro | null> {
  const { Item } = await doc.send(
    new GetCommand({ TableName: tabla, Key: claveCobro(clave), ConsistentRead: true }),
  );
  if (!Item) return null;
  const { estado, monto, fecha } = Item as Cobro;
  return { estado, monto, fecha };
}

/** Crea el cobro como CAPTURADO junto con su CARGO. Devuelve `false` si la clave ya existía. */
export function capturar(datos: Datos, clave: string, monto: number, ahora = new Date()) {
  return escribir(datos, [
    crearCobro(datos.tabla, clave, "CAPTURADO", monto, ahora),
    movimiento(datos.tabla, clave, "CARGO", monto, ahora),
  ]);
}

/** Marca la clave como ANULADA para que un cobro atrasado no capture. */
export function anular(datos: Datos, clave: string, ahora = new Date()) {
  return escribir(datos, [crearCobro(datos.tabla, clave, "ANULADO", 0, ahora)]);
}

/** Pasa de CAPTURADO a REEMBOLSADO junto con su DEVOLUCION. */
export function devolver(datos: Datos, clave: string, monto: number, ahora = new Date()) {
  return escribir(datos, [
    {
      Update: {
        TableName: datos.tabla,
        Key: claveCobro(clave),
        UpdateExpression: "SET estado = :nuevo, fecha = :fecha",
        ConditionExpression: "estado = :capturado",
        ExpressionAttributeValues: {
          ":nuevo": "REEMBOLSADO",
          ":capturado": "CAPTURADO",
          ":fecha": ahora.toISOString(),
        },
      },
    },
    movimiento(datos.tabla, clave, "DEVOLUCION", monto, ahora),
  ]);
}

/** `true` si se escribió, `false` si la condición del cobro ya no se cumple. */
async function escribir(datos: Datos, elementos: Parameters<typeof escribirTransaccion>[1]) {
  const cancelada = await escribirTransaccion(datos, elementos);
  if (!cancelada) return true;
  if (cancelada.CancellationReasons?.[0]?.Code === "ConditionalCheckFailed") return false;
  throw cancelada;
}

function crearCobro(
  tabla: string,
  clave: string,
  estado: Cobro["estado"],
  monto: number,
  ahora: Date,
) {
  return {
    Put: {
      TableName: tabla,
      Item: {
        ...claveCobro(clave),
        estado,
        monto,
        fecha: ahora.toISOString(),
        expira: expiraEn(ahora),
      },
      ConditionExpression: "attribute_not_exists(PK)",
    },
  };
}

function movimiento(
  tabla: string,
  clave: string,
  tipo: TipoMovimiento,
  monto: number,
  ahora: Date,
) {
  return {
    Put: { TableName: tabla, Item: itemMovimiento(reservaDeCobro(clave), tipo, monto, ahora) },
  };
}
