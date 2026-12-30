import { elegirMensaje } from "@intenta-romperlo/compartido";
import type { Vista } from "../api/cliente.ts";
import type { Textos } from "../textos/tipos.ts";

/** La frase del reporte. Vacía si todavía no hay reporte. */
export function mensajeDe(t: Textos, vista: Vista | null): string {
  if (!vista?.reporte) return "";
  const { reserva, reporte } = vista;
  return t.mensajes[elegirMensaje(reserva, reporte)](reporte.cobrosHechos);
}
