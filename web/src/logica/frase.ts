import type { Vista } from "../api/cliente.ts";
import type { Textos } from "../textos/tipos.ts";

/** El último evento, contado como frase. Vacía cuando ya se ve el reporte. */
export function fraseDe(
  t: Textos,
  vista: Vista | null,
  enviando: boolean,
  /** El ataque llegó preparado en el enlace y el botón se puede pulsar. */
  listo: boolean,
  /** Ya no se consulta: no se promete nada en marcha. */
  detenido = false,
): string {
  if (!vista) return enviando ? "" : listo ? t.listo : t.vacio;
  const { reserva, eventos, reporte } = vista;
  if (reporte) return "";
  const cerrada =
    reserva.estado === "CANCELADA" ||
    (reserva.estado === "CONFIRMADA" && reserva.pasos.aviso.estado !== "PENDIENTE");
  if (!reserva.defensas && cerrada && !detenido) return t.contando;
  const ultimo = eventos.at(-1);
  return ultimo ? t.eventos[ultimo.codigo](ultimo.intento ?? 1) : "";
}
