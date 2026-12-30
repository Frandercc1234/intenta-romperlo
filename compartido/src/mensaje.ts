import type { CodigoMensaje, Reporte, Reserva } from "./tipos.ts";

/** El orden importa: dinero sin devolver, cobro doble, aviso perdido y al final los demás. */
export function elegirMensaje(reserva: Reserva, reporte: Reporte): CodigoMensaje {
  const { estado, cobrosHechos, cobrosReembolsados, defensas, avisoEnviado } = reporte;

  if (estado === "CANCELADA" && cobrosHechos > cobrosReembolsados) return "DINERO_SIN_DEVOLVER";
  if (cobrosHechos > 1) return "COBRO_REPETIDO";
  if (reserva.pasos.aviso.estado === "FALLIDO") return "AVISO_PERDIDO";

  if (estado === "CANCELADA") {
    if (reserva.motivoCancelacion === "SIN_CUPO") return "CANCELADA_SIN_CUPO";
    return cobrosHechos === 0 ? "CANCELADA_SIN_COBRO" : "CANCELADA_COBRO";
  }
  if (!defensas && reserva.sabotajes.length === 0) return "SIN_SABOTAJE_CON_SUERTE";
  return avisoEnviado ? "CONFIRMADA_AVISO_ENVIADO" : "CONFIRMADA_AVISO_EN_ESPERA";
}
