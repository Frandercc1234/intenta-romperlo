import { setTimeout as esperar } from "node:timers/promises";
import { ResourceInUseException } from "@aws-sdk/client-dynamodb";

const INTENTOS = 10;

/** El contenedor recién creado tarda en aceptar conexiones: se reintenta unos 5 segundos. */
export async function prepararTabla(
  crear: () => Promise<void>,
  { esperaMs = 500 } = {},
): Promise<void> {
  for (let intento = 1; ; intento++) {
    try {
      return await crear();
    } catch (error) {
      if (error instanceof ResourceInUseException) return;
      if (intento === INTENTOS) throw error;
      await esperar(esperaMs);
    }
  }
}
