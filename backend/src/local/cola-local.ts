import type { MensajeCola } from "@intenta-romperlo/compartido";
import type { Cola } from "../puertos/cola.ts";

/** Como `maxReceiveCount` de la cola real. */
const MAX_ENTREGAS = 5;

/**
 * La cola del modo local. Respeta las esperas, reentrega el mensaje si el worker falla y atiende
 * varios a la vez, cada uno con su reloj.
 */
export function colaLocal(
  entregar: (mensaje: MensajeCola) => Promise<void>,
  { reentregaMs = 1000 } = {},
): Cola & { detener(): void } {
  const relojes = new Set<NodeJS.Timeout>();
  let detenida = false;

  function programar(mensaje: MensajeCola, ms: number, entrega: number) {
    if (detenida) return;
    const reloj = setTimeout(async () => {
      relojes.delete(reloj);
      try {
        await entregar(mensaje);
      } catch (error) {
        const repite = entrega < MAX_ENTREGAS;
        const destino = repite ? "Se reentrega" : "A la DLQ";
        console.error(`${destino}: ${JSON.stringify(mensaje)}`, error);
        if (repite) programar(mensaje, reentregaMs, entrega + 1);
      }
    }, ms);
    relojes.add(reloj);
  }

  return {
    async enviar(mensaje, esperaSegundos) {
      programar(mensaje, esperaSegundos * 1000, 1);
    },
    detener() {
      detenida = true;
      for (const reloj of relojes) clearTimeout(reloj);
      relojes.clear();
    },
  };
}
