import type { MensajeCola } from "@intenta-romperlo/compartido";

export interface Cola {
  enviar(mensaje: MensajeCola, esperaSegundos: number): Promise<void>;
}
