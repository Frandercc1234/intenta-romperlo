import type { MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import { itemEvento } from "../datos/eventos.ts";
import { leerReserva } from "../datos/reservas.ts";
import { cambioCupos } from "../datos/sesiones.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { TiempoAgotado } from "../puertos/proveedor-pagos.ts";
import { auditar } from "./auditar.ts";
import type { Contexto } from "./contexto.ts";
import { reenviar } from "./envios.ts";
import { conDefensas } from "./politica.ts";

/** Devuelve el dinero y libera el cupo. Cada parte se puede repetir. */
export async function compensar(contexto: Contexto, reserva: Reserva, mensaje: MensajeCola) {
  const { datos, proveedor, ahora } = contexto;
  const { reservaId, sesionId } = reserva;

  if (reserva.estado === "EN_PROCESO") {
    const iniciada = await escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        si: { estado: "EN_PROCESO", "pasos.cobro.estado": "PENDIENTE" },
        poner: { estado: "COMPENSANDO", "pasos.cobro.estado": "FALLIDO" },
      }),
      {
        Put: {
          TableName: datos.tabla,
          Item: itemEvento(reservaId, "COMPENSACION_INICIADA", "cobro", ahora()),
        },
      },
    ]);
    // Si otro mensaje logró cobrar, no se compensa.
    if (!iniciada && (await leerReserva(datos, reservaId))?.estado !== "COMPENSANDO") return;
  }

  let devuelto;
  try {
    devuelto = await proveedor.reembolsar(conDefensas.claveDeCobro(reservaId));
  } catch (error) {
    if (!(error instanceof TiempoAgotado)) throw error;
    return reenviar(contexto, reserva, mensaje, 4, error);
  }

  const evento = (codigo: "DINERO_DEVUELTO" | "CUPO_LIBERADO", orden: number) => ({
    Put: {
      TableName: datos.tabla,
      Item: itemEvento(reservaId, codigo, "cupo", ahora(), orden),
    },
  });
  await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      si: { estado: "COMPENSANDO" },
      poner: {
        estado: "CANCELADA",
        motivoCancelacion: "COBRO_SIN_CONFIRMAR",
        "pasos.cupo.estado": "COMPENSADO",
      },
    }),
    cambioCupos(datos.tabla, sesionId, 1, ahora()),
    ...(devuelto.estado === "REEMBOLSADO" ? [evento("DINERO_DEVUELTO", 0)] : []),
    evento("CUPO_LIBERADO", 1),
  ]);
  await auditar(contexto, reservaId);
}
