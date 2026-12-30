import { randomUUID } from "node:crypto";
import type { Movimiento, TipoMovimiento } from "@intenta-romperlo/compartido";
import { expiraEn } from "./claves.ts";
import type { Datos } from "./cliente.ts";
import { consultarReserva } from "./consultas.ts";

/** Libro contable: una fila nueva por cada vez que el proveedor cobra o devuelve de verdad. */
export function itemMovimiento(
  reservaId: string,
  tipo: TipoMovimiento,
  monto: number,
  ahora: Date,
) {
  return {
    PK: `RES#${reservaId}`,
    SK: `MOV#${randomUUID()}`,
    tipo,
    monto,
    fecha: ahora.toISOString(),
    expira: expiraEn(ahora),
  };
}

export async function listarMovimientos(datos: Datos, reservaId: string): Promise<Movimiento[]> {
  const items = await consultarReserva(datos, reservaId, "MOV#");
  return items.map((item) => {
    const { tipo, monto, fecha } = item as unknown as Movimiento;
    return { tipo, monto, fecha };
  });
}
