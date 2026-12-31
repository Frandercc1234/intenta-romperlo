import { ErrorApi, type Api } from "../api/cliente.ts";

const INTENTOS = 3;

/** El navegador rechazó la petición sin dar respuesta: sin red o API apagada. No por plazo. */
export const sinRespuesta = (error: unknown) =>
  error instanceof ErrorApi && error.estado === undefined && !error.agotada;

/**
 * Con el freno puesto, la API contesta sin las cabeceras CORS y el navegador lo ve como un fallo
 * de red. Se distingue de un corte del visitante con un sondeo: el servidor sigue contestando.
 * Solo es `true` si eso se repite tres veces.
 */
export async function apagada(
  api: Api,
  sesionId: string,
  esperar: (ms: number) => Promise<void>,
): Promise<boolean> {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      await api.leerSesion(sesionId);
      return false;
    } catch (error) {
      if (!sinRespuesta(error) || !(await api.alcanzable())) return false;
    }
    if (intento < INTENTOS) await esperar(2000);
  }
  return true;
}
