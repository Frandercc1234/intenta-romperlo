/** Prueba de humo contra una API en marcha: `npm run humo -- <url>`. */
import { randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import type { Cobro, Reporte, Reserva } from "@intenta-romperlo/compartido";
import { CASOS, revisar, type Caso, type Obtenido } from "./humo-casos.ts";

const PLAZO_MS = 90_000;

interface Vista {
  reserva: Reserva;
  cobros: Cobro[];
  reporte: Reporte | null;
}

const url = process.argv[2]?.replace(/\/$/, "");
if (!url) {
  console.error("Uso: npm run humo -- <url de la API>");
  process.exit(1);
}

async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(url + ruta, { signal: AbortSignal.timeout(15_000), ...opciones });
  const cuerpo = await respuesta.text();
  if (!respuesta.ok) throw new Error(`${ruta} respondió ${respuesta.status}: ${cuerpo}`);
  return JSON.parse(cuerpo) as T;
}

async function hasta(reservaId: string, listo: (vista: Vista) => boolean): Promise<Vista> {
  const limite = Date.now() + PLAZO_MS;
  for (;;) {
    const vista = await pedir<Vista>(`/reservas/${reservaId}`);
    if (listo(vista)) return vista;
    if (Date.now() > limite) throw new Error(`La reserva ${reservaId} no terminó a tiempo`);
    await esperar(500);
  }
}

async function correr({ sabotajes, defensas }: Caso): Promise<Obtenido> {
  const { sesionId } = await pedir<{ sesionId: string }>("/sesiones", { method: "POST" });
  const peticion = {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": randomUUID() },
    body: JSON.stringify({ sesionId, sabotajes, defensas, prueba: true }),
  };
  // El doble clic son dos POST a la vez con la misma clave.
  const veces = sabotajes.includes("DOBLE_CLIC") ? [1, 2] : [1];
  const respuestas = await Promise.all(
    veces.map(() => pedir<{ reservaId: string }>("/reservas", peticion)),
  );
  const reservaId = respuestas[0]!.reservaId;

  let vista = await hasta(reservaId, (v) => v.reporte !== null);
  const avisoAntes = vista.reserva.pasos.aviso.estado;
  if (defensas && sabotajes.includes("AVISOS_APAGADOS")) {
    await pedir(`/reservas/${reservaId}/avisos/encender`, { method: "POST" });
    vista = await hasta(reservaId, (v) => v.reserva.pasos.aviso.estado === "HECHO");
  }

  const sesion = await pedir<{ cuposDisponibles: number }>(`/sesiones/${sesionId}`);
  const reporte = vista.reporte!;
  return {
    estado: reporte.estado,
    cobros: reporte.cobrosHechos,
    devoluciones: reporte.cobrosReembolsados,
    capturados: vista.cobros.filter((c) => c.estado === "CAPTURADO").length,
    avisoAntes,
    aviso: vista.reserva.pasos.aviso.estado,
    cupos: sesion.cuposDisponibles,
    unaReserva: respuestas.every((r) => r.reservaId === reservaId),
    peticionesRepetidas: reporte.peticionesRepetidas,
    reintentos: reporte.reintentos,
    duracionMs: reporte.duracionMs,
  };
}

const contador = () => pedir<object>("/contador").then((c) => JSON.stringify(c));

const antes = await contador();
const filas = [];
const fallos: string[] = [];
for (const caso of CASOS) {
  const inicio = Date.now();
  let obtenido: Obtenido | undefined;
  try {
    obtenido = await correr(caso);
    fallos.push(...revisar(caso, obtenido).map((f) => `${caso.nombre}: ${f}`));
  } catch (error) {
    fallos.push(`${caso.nombre}: ${error instanceof Error ? error.message : error}`);
  }
  filas.push({
    caso: caso.nombre,
    estado: obtenido?.estado ?? "ERROR",
    cobros: obtenido?.cobros,
    devoluciones: obtenido?.devoluciones,
    segundos: Number(((Date.now() - inicio) / 1000).toFixed(1)),
  });
}
const despues = await contador();
// En una API con visitantes, otra reserva real también mueve el contador.
if (despues !== antes) fallos.push(`el contador cambió: ${antes} → ${despues}`);

console.table(filas);
if (fallos.length > 0) {
  console.error(`Fallos:\n- ${fallos.join("\n- ")}`);
  process.exit(1);
}
console.log(`Los ${CASOS.length} casos coinciden y el contador no cambió.`);
