import type { MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import type { Contexto } from "./contexto.ts";

/** Pasado este tiempo una reserva ya no se reenvía: la cierra el vigilante. */
const TOPE_REENVIOS_MS = 10 * 60_000;

/** Entre un paso y el siguiente se espera 1 s para que el visitante vea el avance. */
export function enviar(
  { cola }: Contexto,
  reservaId: string,
  paso: MensajeCola["paso"],
  intento = 1,
  esperaSegundos = 1,
) {
  return cola.enviar({ reservaId, paso, intento }, esperaSegundos);
}

/**
 * El mismo mensaje, sin gastar un intento. Pasado el tope, una reserva auditada ya no la ve el
 * vigilante: se lanza `causa` para que SQS reintente y al final llegue a la DLQ.
 */
export async function reenviar(
  { cola, ahora }: Contexto,
  reserva: Reserva,
  mensaje: MensajeCola,
  esperaSegundos: number,
  causa: Error,
): Promise<void> {
  if (ahora().getTime() - Date.parse(reserva.creadaEn) >= TOPE_REENVIOS_MS) {
    if (reserva.auditada) throw causa;
    return;
  }
  await cola.enviar(mensaje, esperaSegundos);
}
