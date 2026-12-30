import { setTimeout as esperar } from "node:timers/promises";
import { ConflictoPersistente } from "../datos/transaccion.ts";

/** Con las esperas suma unos 3 s: cabe en los 15 s de la Lambda aun tras un cobro sin respuesta. */
const RONDAS = 5;
const ESPERA_MS = 200;

/**
 * Para escribir después de cobrar sin defensas: reenviar el mensaje cobraría otra vez, así que se
 * insiste dentro de él. Devuelve `false` si el conflicto no se resuelve.
 */
export async function insistir(escribir: () => Promise<boolean>): Promise<boolean> {
  for (let ronda = 1; ; ronda++) {
    try {
      return await escribir();
    } catch (error) {
      if (!(error instanceof ConflictoPersistente)) throw error;
      if (ronda === RONDAS) return false;
      await esperar(ronda * ESPERA_MS);
    }
  }
}
