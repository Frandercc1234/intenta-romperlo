import type { MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import { guardarEvento, itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { TiempoAgotado } from "../puertos/proveedor-pagos.ts";
import { compensar } from "./compensar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";

const MAX_INTENTOS = 3;

export const claveDeCobro = (reservaId: string) => `${reservaId}:cobro`;

export async function cobrar(contexto: Contexto, reserva: Reserva, mensaje: MensajeCola) {
  const { datos, proveedor, ahora } = contexto;
  const { reservaId, monto, sabotajes } = reserva;
  const { intento } = mensaje;

  let respuesta;
  try {
    const clave = claveDeCobro(reservaId);
    respuesta = await proveedor.cobrar(clave, monto, sabotajes.includes("COBRO_CAE"));
  } catch (error) {
    if (!(error instanceof TiempoAgotado)) throw error;
    await guardarEvento(datos, reservaId, "COBRO_SIN_RESPUESTA", "cobro", ahora(), 0, intento);
    // Espera 2 s y 4 s antes del segundo y tercer intento.
    if (intento < MAX_INTENTOS) {
      return enviar(contexto, reservaId, "cobro", intento + 1, intento * 2);
    }
    return compensar(contexto, reserva, mensaje);
  }

  // Anulado o reembolsado: otro mensaje está compensando.
  if (respuesta.estado !== "CAPTURADO") return;

  const anotado = await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      si: { estado: "EN_PROCESO", "pasos.cobro.estado": "PENDIENTE" },
      poner: { "pasos.cobro.estado": "HECHO" },
    }),
    {
      Put: { TableName: datos.tabla, Item: itemEvento(reservaId, "COBRO_HECHO", "cobro", ahora()) },
    },
  ]);
  if (respuesta.repetido) {
    await guardarEvento(datos, reservaId, "COBRO_REPETIDO_EVITADO", "cobro", ahora());
  }
  if (!anotado) return "releer";
  await enviar(contexto, reservaId, "guia");
}
