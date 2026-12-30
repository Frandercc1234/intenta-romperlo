import type { CodigoError, Reserva } from "@intenta-romperlo/compartido";
import { itemEvento } from "../datos/eventos.ts";
import { leerReserva } from "../datos/reservas.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import type { Dependencias } from "./app.ts";

/** `PENDIENTE` con la reserva confirmada permite repetir si el envío a la cola falló. */
const sePuede = ({ defensas, estado, pasos }: Reserva) =>
  defensas &&
  (pasos.aviso.estado === "EN_ESPERA" ||
    (pasos.aviso.estado === "PENDIENTE" && estado === "CONFIRMADA"));

/** Devuelve el código de error, o `null` si el aviso quedó enviado a la cola. */
export async function encenderAvisos(
  { datos, cola, ahora }: Dependencias,
  reservaId: string,
): Promise<CodigoError | null> {
  // Si otra petición escribe entre la lectura y la transacción, se vuelve a leer.
  for (let lectura = 0; lectura < 3; lectura++) {
    const reserva = await leerReserva(datos, reservaId);
    if (!reserva) return "RESERVA_NO_EXISTE";
    if (!sePuede(reserva)) return "AVISO_NO_PENDIENTE";

    const antes = reserva.pasos.aviso.estado;
    const evento = itemEvento(reservaId, "AVISOS_ENCENDIDOS", "aviso", ahora());
    const encendido = await escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        si: { estado: "CONFIRMADA", "pasos.aviso.estado": antes },
        poner: { avisosApagados: false, "pasos.aviso.estado": "PENDIENTE" },
      }),
      ...(antes === "EN_ESPERA" ? [{ Put: { TableName: datos.tabla, Item: evento } }] : []),
    ]);
    if (!encendido) continue;

    await cola.enviar({ reservaId, paso: "aviso", intento: 1 }, 0);
    return null;
  }
  throw new Error("La reserva cambió demasiadas veces al encender los avisos");
}
