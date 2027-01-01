import { PASOS, type EstadoPaso, type Paso } from "@intenta-romperlo/compartido";
import type { Vista } from "../api/cliente.ts";

export type EstadoVisible = "pend" | "curso" | "ok" | "mal" | "espera" | "deshecho";
export interface PasoVisible {
  paso: Paso;
  estado: EstadoVisible;
  intento?: number;
}
export interface Comprobante {
  numero: number;
  monto: number;
  fecha: string;
  marca: "cobrado" | "deMas" | "sinDevolver" | "devuelto";
}

const VISIBLE: Record<EstadoPaso, EstadoVisible> = {
  PENDIENTE: "pend",
  HECHO: "ok",
  FALLIDO: "mal",
  COMPENSADO: "deshecho",
  EN_ESPERA: "espera",
};

export function recorrido(
  vista: Vista | null,
  enviando: boolean,
  /** Ya no se consulta: se muestra lo leído, sin ningún paso en curso. */
  detenido = false,
): PasoVisible[] {
  const reserva = vista?.reserva;
  // Solo el primer paso pendiente está en curso, y ninguno si se está deshaciendo.
  const activa = reserva
    ? reserva.estado === "EN_PROCESO" || reserva.estado === "CONFIRMADA"
    : enviando;
  let libre = activa && !detenido;
  return PASOS.map((paso) => {
    const datos = reserva?.pasos[paso];
    const estado = VISIBLE[datos?.estado ?? "PENDIENTE"];
    if (estado !== "pend" || !libre) return { paso, estado };
    libre = false;
    const intento = datos?.intentos ?? 0;
    return { paso, estado: "curso", ...(intento > 1 && { intento }) };
  });
}

/** Lo que cobró el banco. Un cobro anulado nunca se hizo y no se muestra. */
export function comprobantes(vista: Vista | null): Comprobante[] {
  if (!vista) return [];
  const cancelada = vista.reserva.estado === "CANCELADA";
  return vista.cobros
    .filter((cobro) => cobro.estado !== "ANULADO")
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(({ estado, monto, fecha }, i) => ({
      numero: i + 1,
      monto,
      fecha,
      marca:
        estado === "REEMBOLSADO"
          ? "devuelto"
          : cancelada
            ? "sinDevolver"
            : i > 0
              ? "deMas"
              : "cobrado",
    }));
}
