import { calcularReporte } from "@intenta-romperlo/compartido";
import type { Datos } from "../datos/cliente.ts";
import { listarCobros } from "../datos/cobros.ts";
import { listarEventos } from "../datos/eventos.ts";
import { listarMovimientos } from "../datos/movimientos.ts";
import { leerReserva } from "../datos/reservas.ts";

export async function verReserva(datos: Datos, reservaId: string) {
  // La reserva se lee primero: si ya está auditada, lo demás se lee completo después.
  const reserva = await leerReserva(datos, reservaId);
  if (!reserva) return null;
  const [eventos, cobros, movimientos] = await Promise.all([
    listarEventos(datos, reservaId),
    listarCobros(datos, reservaId),
    listarMovimientos(datos, reservaId),
  ]);
  const reporte = calcularReporte(reserva, eventos, movimientos);
  return { reserva, eventos, cobros, reporte };
}
