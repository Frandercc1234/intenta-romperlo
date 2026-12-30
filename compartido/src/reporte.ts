import type { CodigoEvento, Evento, Movimiento, Reporte, Reserva } from "./tipos.ts";

const FINALES: CodigoEvento[] = [
  "GUIA_CONFIRMADO",
  "SIN_CUPO",
  "CUPO_LIBERADO",
  "RESERVA_ABANDONADA",
];

export function calcularReporte(
  reserva: Reserva,
  eventos: Evento[],
  movimientos: Movimiento[],
): Reporte | null {
  const { auditada, estado, defensas, pasos } = reserva;
  if (!auditada || (estado !== "CONFIRMADA" && estado !== "CANCELADA")) return null;

  const contar = (...codigos: CodigoEvento[]) =>
    eventos.filter((e) => codigos.includes(e.codigo)).length;

  return {
    defensas,
    estado,
    cobrosHechos: movimientos.filter((m) => m.tipo === "CARGO").length,
    cobrosReembolsados: movimientos.filter((m) => m.tipo === "DEVOLUCION").length,
    peticionesRepetidas: contar("PETICION_REPETIDA"),
    reintentos: contar("COBRO_SIN_RESPUESTA", "AVISO_FALLO"),
    avisoEnviado: pasos.aviso.estado === "HECHO",
    duracionMs: duracion(eventos),
  };
}

function duracion(eventos: Evento[]): number {
  const inicio = eventos.find((e) => e.codigo === "RESERVA_CREADA");
  const fin = eventos.find((e) => FINALES.includes(e.codigo));
  return inicio && fin ? Date.parse(fin.fecha) - Date.parse(inicio.fecha) : 0;
}
