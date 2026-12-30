import type { CodigoEvento, MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import { expiraEn } from "../datos/claves.ts";
import { guardarEvento, itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { cerrar } from "./cerrar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";
import { politicaDe } from "./politica.ts";

export async function avisar(contexto: Contexto, reserva: Reserva, { intento }: MensajeCola) {
  const { datos, ahora } = contexto;
  const { reservaId } = reserva;
  const pendiente = { "pasos.aviso.estado": "PENDIENTE" };
  const evento = (codigo: CodigoEvento) => ({
    Put: { TableName: datos.tabla, Item: itemEvento(reservaId, codigo, "aviso", ahora()) },
  });

  if (reserva.avisosApagados) {
    const { intentos, registraFallos, estado, evento: codigo } = politicaDe(reserva).avisoApagado;
    if (registraFallos) {
      await guardarEvento(datos, reservaId, "AVISO_FALLO", "aviso", ahora(), 0, intento);
    }
    if (intento < intentos) {
      return enviar(contexto, reservaId, "aviso", intento + 1, intento * 2);
    }
    const anotado = await escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        // Si entretanto los encendieron, no se anota: se vuelve a leer y se envía.
        si: { ...pendiente, avisosApagados: true },
        poner: { "pasos.aviso.estado": estado },
      }),
      evento(codigo),
    ]);
    if (!anotado) return "releer";
    return cerrar(contexto, reserva);
  }

  const fecha = ahora().toISOString();
  const enviado = await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      si: pendiente,
      poner: { "pasos.aviso.estado": "HECHO" },
    }),
    {
      Put: {
        TableName: datos.tabla,
        Item: { PK: `RES#${reservaId}`, SK: "AVISO", fecha, expira: expiraEn(ahora()) },
        ConditionExpression: "attribute_not_exists(PK)",
      },
    },
    evento("AVISO_ENVIADO"),
  ]);
  if (!enviado) return "releer";
  await cerrar(contexto, reserva);
}
