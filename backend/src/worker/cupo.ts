import type { Reserva } from "@intenta-romperlo/compartido";
import { itemEvento } from "../datos/eventos.ts";
import { cambioCupos } from "../datos/sesiones.ts";
import { escribirSi, escribirTransaccion } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { auditar } from "./auditar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";

export async function apartarCupo(contexto: Contexto, reserva: Reserva) {
  const { datos, ahora } = contexto;
  const { reservaId, sesionId } = reserva;
  const si = { estado: "EN_PROCESO", "pasos.cupo.estado": "PENDIENTE" };

  // La reserva va primero: escribirTransaccion decide por el primer elemento.
  const cancelada = await escribirTransaccion(datos, [
    cambioReserva(datos.tabla, reservaId, { si, poner: { "pasos.cupo.estado": "HECHO" } }),
    cambioCupos(datos.tabla, sesionId, -1, ahora()),
    {
      Put: {
        TableName: datos.tabla,
        Item: itemEvento(reservaId, "CUPO_APARTADO", "cupo", ahora()),
      },
    },
  ]);
  if (!cancelada) return enviar(contexto, reservaId, "cobro");

  const [deLaReserva, deLaSesion] = cancelada.CancellationReasons ?? [];
  if (deLaReserva?.Code === "ConditionalCheckFailed") return "releer";
  if (deLaSesion?.Code !== "ConditionalCheckFailed") throw cancelada;

  const anotado = await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      si,
      poner: { estado: "CANCELADA", motivoCancelacion: "SIN_CUPO" },
    }),
    { Put: { TableName: datos.tabla, Item: itemEvento(reservaId, "SIN_CUPO", "cupo", ahora()) } },
  ]);
  if (!anotado) return "releer";
  await auditar(contexto, reservaId);
}
