/** Datos de ejemplo para las pruebas. */
import type { CodigoEvento, EstadoPaso, Evento, Movimiento, Reserva } from "./tipos.ts";

const INICIO = Date.parse("2026-12-30T10:00:00.000Z");
const enMs = (ms: number) => new Date(INICIO + ms).toISOString();

export function reserva(cambios: Partial<Reserva> = {}, aviso: EstadoPaso = "HECHO"): Reserva {
  const hecho = { estado: "HECHO" as const, intentos: 1 };
  return {
    reservaId: "3f0e1c52-8d4a-4b7e-9a3c-2f6d5e8b1a90",
    sesionId: "b7a2d914-6c3f-4e85-8b12-0d9f4a7c6e31",
    estado: "CONFIRMADA",
    sabotajes: [],
    defensas: true,
    avisosApagados: false,
    prueba: false,
    pasos: { cupo: hecho, cobro: hecho, guia: hecho, aviso: { estado: aviso, intentos: 1 } },
    monto: 85,
    creadaEn: enMs(0),
    auditada: true,
    expira: 0,
    ...cambios,
  };
}

export function evento(codigo: CodigoEvento, ms = 0): Evento {
  return { codigo, paso: "cupo", fecha: enMs(ms) };
}

export const cargo: Movimiento = { tipo: "CARGO", monto: 85, fecha: enMs(0) };
export const devolucion: Movimiento = { tipo: "DEVOLUCION", monto: 85, fecha: enMs(0) };
