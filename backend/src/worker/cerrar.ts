import type { Reserva } from "@intenta-romperlo/compartido";
import { auditar } from "./auditar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";
import { politicaDe } from "./politica.ts";

/** La reserva terminó: se audita ahora o con un mensaje aparte, según la política. */
export async function cerrar(contexto: Contexto, reserva: Reserva): Promise<void> {
  const { esperaAuditoria } = politicaDe(reserva);
  if (esperaAuditoria === null) return auditar(contexto, reserva.reservaId);
  await enviar(contexto, reserva.reservaId, "auditar", 1, esperaAuditoria);
}
