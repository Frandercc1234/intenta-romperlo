import type { Api, Pedido, Vista } from "../api/cliente.ts";

/** Manda la reserva y devuelve su id. El doble clic son dos POST a la vez con la misma clave. */
export async function enviarReserva(api: Api, clave: string, pedido: Pedido): Promise<string> {
  const veces = pedido.sabotajes.includes("DOBLE_CLIC") ? [1, 2] : [1];
  // Con que una llegue, la reserva existe: no se espera a la otra.
  try {
    const { reservaId } = await Promise.any(veces.map(() => api.reservar(clave, pedido)));
    return reservaId;
  } catch (error) {
    throw (error as AggregateError).errors[0];
  }
}

/** Ya no hay nada que esperar: salió el reporte y, si la reserva está firme, el aviso se movió. */
export function terminada({ reserva, reporte }: Vista): boolean {
  if (!reporte) return false;
  return !(reporte.estado === "CONFIRMADA" && reserva.pasos.aviso.estado === "PENDIENTE");
}
