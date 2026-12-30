import { PASOS, type Reserva } from "@intenta-romperlo/compartido";
import { activasAntesDe } from "../datos/activas.ts";
import type { Datos } from "../datos/cliente.ts";
import { sumaContador } from "../datos/contador.ts";
import { leerReserva } from "../datos/reservas.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import type { Cola } from "../puertos/cola.ts";
import { politicaDe } from "../worker/politica.ts";

/** Antes de esto puede haber un mensaje en camino. */
const EDAD_MINIMA_MS = 5 * 60_000;
/** A partir de aquí se da por perdida. */
const EDAD_MAXIMA_MS = 6 * 3600_000;

export interface Dependencias {
  datos: Datos;
  cola: Cola;
  ahora: () => Date;
}

/** Retoma las reservas atascadas y cierra las que ya no tienen arreglo. */
export async function rescatar(dependencias: Dependencias): Promise<void> {
  const { datos, ahora } = dependencias;
  const momento = ahora().getTime();
  const errores: unknown[] = [];
  let revisadas = 0;

  for await (const pagina of activasAntesDe(datos, new Date(momento - EDAD_MINIMA_MS))) {
    for (const reservaId of pagina) {
      revisadas++;
      try {
        await atender(dependencias, reservaId, momento);
      } catch (error) {
        console.error(`El vigilante no pudo con la reserva ${reservaId}`, error);
        errores.push(error);
      }
    }
  }
  if (errores.length > 0) {
    throw new AggregateError(errores, `Fallaron ${errores.length} de ${revisadas} reservas`);
  }
}

async function atender({ datos, cola }: Dependencias, reservaId: string, momento: number) {
  const reserva = await leerReserva(datos, reservaId);
  if (!reserva || reserva.auditada) return;

  if (momento - Date.parse(reserva.creadaEn) >= EDAD_MAXIMA_MS) return abandonar(datos, reserva);
  // Si todos están hechos, el aviso basta: el worker cierra y audita.
  const paso = PASOS.find((p) => reserva.pasos[p].estado !== "HECHO") ?? "aviso";
  await cola.enviar({ reservaId, paso, intento: 1 }, 0);
}

/** La cierra sin tocar su estado: el reporte se queda en `null` y cuenta como perdida. */
async function abandonar(datos: Datos, reserva: Reserva) {
  const publica = politicaDe(reserva).sumaAlContador && !reserva.prueba;
  await escribirSi(datos, [
    cambioReserva(datos.tabla, reserva.reservaId, {
      poner: { auditada: true },
      quitar: ["activa"],
      siFalta: "auditada",
    }),
    ...(publica
      ? [
          sumaContador(datos.tabla, {
            reservas: 1,
            ataques: 0,
            cobrosDobles: 0,
            reservasPerdidas: 1,
          }),
        ]
      : []),
  ]);
}
