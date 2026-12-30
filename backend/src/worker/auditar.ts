import { sumaContador } from "../datos/contador.ts";
import { listarMovimientos } from "../datos/movimientos.ts";
import { leerReserva } from "../datos/reservas.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import type { Contexto } from "./contexto.ts";
import { politicaDe } from "./politica.ts";

/** Cierra la reserva y mide el daño desde los movimientos. La segunda vez no hace nada. */
export async function auditar({ datos }: Contexto, reservaId: string): Promise<void> {
  const reserva = await leerReserva(datos, reservaId);
  if (!reserva || reserva.auditada) return;
  const { estado, prueba, sabotajes } = reserva;
  if (estado !== "CONFIRMADA" && estado !== "CANCELADA") return;

  const movimientos = await listarMovimientos(datos, reservaId);
  const cargos = movimientos.filter((m) => m.tipo === "CARGO").length;
  const sinDevolver = cargos - (movimientos.length - cargos);
  const perdida = estado === "CONFIRMADA" ? sinDevolver <= 0 : sinDevolver > 0;
  const publica = politicaDe(reserva).sumaAlContador && !prueba;

  await escribirSi(datos, [
    cambioReserva(datos.tabla, reservaId, {
      poner: { auditada: true },
      quitar: ["activa"],
      siFalta: "auditada",
    }),
    ...(publica
      ? [
          sumaContador(datos.tabla, {
            reservas: 1,
            ataques: sabotajes.length,
            cobrosDobles: Math.max(cargos - 1, 0),
            reservasPerdidas: perdida ? 1 : 0,
          }),
        ]
      : []),
  ]);
}
