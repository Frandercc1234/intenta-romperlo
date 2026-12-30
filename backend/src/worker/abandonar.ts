import type { Reserva } from "@intenta-romperlo/compartido";
import { itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { cerrar } from "./cerrar.ts";
import type { Contexto } from "./contexto.ts";
import { insistir } from "./insistir.ts";

/** Lo que hace el sistema ingenuo: cancela sin devolver nada y deja el cupo bloqueado. */
export async function abandonar(contexto: Contexto, reserva: Reserva) {
  const { datos, ahora } = contexto;
  const { reservaId } = reserva;

  const abandonada = await insistir(() =>
    escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        si: { estado: "EN_PROCESO", "pasos.cobro.estado": "PENDIENTE" },
        poner: {
          estado: "CANCELADA",
          motivoCancelacion: "COBRO_SIN_CONFIRMAR",
          "pasos.cobro.estado": "FALLIDO",
        },
      }),
      {
        Put: {
          TableName: datos.tabla,
          Item: itemEvento(reservaId, "RESERVA_ABANDONADA", "cobro", ahora()),
        },
      },
    ]),
  );
  // Si otro mensaje ya la cerró o el conflicto no cede, no se vuelve a leer ni se reenvía:
  // cobraría otra vez.
  if (abandonada) await cerrar(contexto, reserva);
}
