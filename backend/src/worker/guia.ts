import type { Reserva } from "@intenta-romperlo/compartido";
import { itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";

export async function confirmarGuia(contexto: Contexto, reserva: Reserva) {
  const { datos, ahora } = contexto;
  const { reservaId } = reserva;

  const anotado = await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      si: { estado: "EN_PROCESO", "pasos.guia.estado": "PENDIENTE" },
      poner: { "pasos.guia.estado": "HECHO", estado: "CONFIRMADA" },
    }),
    {
      Put: {
        TableName: datos.tabla,
        Item: itemEvento(reservaId, "GUIA_CONFIRMADO", "guia", ahora()),
      },
    },
  ]);
  if (!anotado) return "releer";
  await enviar(contexto, reservaId, "aviso");
}
