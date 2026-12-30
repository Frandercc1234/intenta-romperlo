import type { MensajeCola } from "@intenta-romperlo/compartido";
import type { Cola } from "./cola.ts";

/** Guarda los mensajes; quien la usa decide cuándo y en qué orden entregarlos. */
export class ColaEnMemoria implements Cola {
  readonly pendientes: { mensaje: MensajeCola; esperaSegundos: number }[] = [];

  async enviar(mensaje: MensajeCola, esperaSegundos: number): Promise<void> {
    this.pendientes.push({ mensaje, esperaSegundos });
  }
}
