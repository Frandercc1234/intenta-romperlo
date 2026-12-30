import type { MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import { expiraEn } from "../datos/claves.ts";
import { guardarEvento, itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { auditar } from "./auditar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";

const MAX_INTENTOS = 3;

export async function avisar(contexto: Contexto, reserva: Reserva, { intento }: MensajeCola) {
  const { datos, ahora } = contexto;
  const { reservaId } = reserva;
  const pendiente = { "pasos.aviso.estado": "PENDIENTE" };
  const evento = (codigo: "AVISO_EN_ESPERA" | "AVISO_ENVIADO") => ({
    Put: { TableName: datos.tabla, Item: itemEvento(reservaId, codigo, "aviso", ahora()) },
  });

  if (reserva.avisosApagados) {
    await guardarEvento(datos, reservaId, "AVISO_FALLO", "aviso", ahora(), 0, intento);
    if (intento < MAX_INTENTOS) {
      return enviar(contexto, reservaId, "aviso", intento + 1, intento * 2);
    }
    const enEspera = await escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        // Si entretanto los encendieron, no se pone en espera: se vuelve a leer y se envía.
        si: { ...pendiente, avisosApagados: true },
        poner: { "pasos.aviso.estado": "EN_ESPERA" },
      }),
      evento("AVISO_EN_ESPERA"),
    ]);
    if (!enEspera) return "releer";
    return auditar(contexto, reservaId);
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
  await auditar(contexto, reservaId);
}
