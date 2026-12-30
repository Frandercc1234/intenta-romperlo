import { crearReserva, type NuevaReserva, type ResultadoCrear } from "../datos/reservas.ts";
import type { Dependencias } from "./app.ts";

/**
 * Crea la reserva y manda el paso `cupo`. Si el envío falla, el cliente repite con la misma clave
 * y entra por el camino de petición repetida, que lo vuelve a mandar.
 */
export async function crear(
  { datos, cola, ahora }: Dependencias,
  nueva: NuevaReserva,
): Promise<ResultadoCrear> {
  const creada = await crearReserva(datos, nueva, ahora());
  if (creada.ok && creada.reserva.estado === "EN_PROCESO") {
    await cola.enviar({ reservaId: creada.reserva.reservaId, paso: "cupo", intento: 1 }, 0);
  }
  return creada;
}
