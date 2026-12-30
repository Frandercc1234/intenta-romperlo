import { SABOTAJES, type MensajeCola } from "@intenta-romperlo/compartido";
import { describe, expect, it } from "vitest";
import { leerReserva } from "../../src/datos/reservas.ts";
import { crearSesion } from "../../src/datos/sesiones.ts";
import { procesar } from "../../src/worker/procesar.ts";
import { tablaDePrueba } from "./ayudas.ts";
import {
  Corte,
  cortando,
  crearMundo,
  encenderAvisos,
  foto,
  MAX_ENTREGAS,
  mensaje,
  midiendoContador,
  type Mundo,
  reservar,
} from "./mundo.ts";

const datos = tablaDePrueba();
const SEMILLA = Number(process.env.SEMILLA || 20261230);
const RESERVAS = 300;

/** mulberry32: el mismo número de semilla repite la misma corrida. */
function azar(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("simulación", () => {
  it(`${RESERVAS} reservas con caídas, duplicados y orden revuelto`, async () => {
    const suerte = azar(SEMILLA);
    const cuenta = { entregas: 0, cortes: 0, agotados: 0, duplicados: 0 };
    try {
      const mundo = crearMundo(datos);
      const contado = await midiendoContador(datos);
      const sesiones: string[] = [];
      for (let i = 0; i < 25; i++) sesiones.push((await crearSesion(datos)).sesionId);

      const reservas = [];
      for (let i = 0; i < RESERVAS; i++) {
        const sesionId = sesiones[i % sesiones.length]!;
        const sabotajes = SABOTAJES.filter(() => suerte() < 0.3);
        const prueba = suerte() < 0.1;
        const { reservaId } = await reservar(mundo, { sesionId, sabotajes, prueba });
        reservas.push({ reservaId, sesionId, sabotajes, prueba });
      }

      const revuelto = cortando(mundo, () => suerte() < 0.08);
      await entregar(mundo, revuelto.mundo, suerte, cuenta);
      // Se encienden los avisos de la mitad de los que quedaron en espera.
      for (const { reservaId } of reservas) {
        const r = await leerReserva(datos, reservaId);
        if (r?.pasos.aviso.estado === "EN_ESPERA" && suerte() < 0.5) {
          await encenderAvisos(mundo, reservaId);
        }
      }
      await entregar(mundo, revuelto.mundo, suerte, cuenta);
      cuenta.cortes = revuelto.cuenta.cortes;

      const confirmadas = new Map<string, number>();
      for (const { reservaId, sesionId } of reservas) {
        const final = await foto(mundo, reservaId);
        const donde = `reserva ${reservaId}: ${JSON.stringify(final)}`;
        expect(["CONFIRMADA", "CANCELADA"], donde).toContain(final.estado);
        expect(final.auditada, donde).toBe(true);
        expect(new Set(final.eventos).size, donde).toBe(final.eventos.length);
        const ok = final.estado === "CONFIRMADA";
        const cargos = final.movimientos.filter((t) => t === "CARGO").length;
        expect(cargos, donde).toBeLessThanOrEqual(1);
        expect(cargos - (final.movimientos.length - cargos), donde).toBe(ok ? 1 : 0);
        if (ok) confirmadas.set(sesionId, (confirmadas.get(sesionId) ?? 0) + 1);
      }
      for (const { reservaId, sesionId } of reservas) {
        const { cupos } = await foto(mundo, reservaId);
        expect(cupos, `sesión ${sesionId}`).toBe(10 - (confirmadas.get(sesionId) ?? 0));
      }

      const reales = reservas.filter((r) => !r.prueba);
      expect(await contado()).toEqual({
        reservas: reales.length,
        ataques: reales.reduce((n, r) => n + r.sabotajes.length, 0),
        cobrosDobles: 0,
        reservasPerdidas: 0,
      });
      // La corrida tiene que haber pasado por los caminos difíciles.
      expect(cuenta.cortes).toBeGreaterThan(100);
      expect(cuenta.duplicados).toBeGreaterThan(50);
      expect(cuenta.agotados).toBeGreaterThan(0);
    } catch (error) {
      console.error(`Falló la simulación. Para repetirla: SEMILLA=${SEMILLA}`);
      throw error;
    }
    console.log(`Simulación con semilla ${SEMILLA}: ${JSON.stringify(cuenta)}`);
  }, 600_000);
});

/** Entrega los mensajes en orden revuelto, con duplicados. */
async function entregar(
  mundo: Mundo,
  conCortes: Mundo,
  suerte: () => number,
  cuenta: { entregas: number; agotados: number; duplicados: number },
) {
  const fallidas = new Map<MensajeCola, number>();
  const repetidos = new Set<MensajeCola>();
  const pendientes = mundo.cola.pendientes;

  while (pendientes.length > 0) {
    if (++cuenta.entregas > 50_000) throw new Error("la cola no se vacía");
    const [siguiente] = pendientes.splice(Math.floor(suerte() * pendientes.length), 1);
    const m = siguiente!.mensaje;
    try {
      await procesar(conCortes, m);
      if (!repetidos.has(m) && suerte() < 0.15) {
        repetidos.add(m);
        cuenta.duplicados++;
        pendientes.push(siguiente!);
      }
    } catch (error) {
      if (!(error instanceof Corte)) throw error;
      const veces = (fallidas.get(m) ?? 0) + 1;
      fallidas.set(m, veces);
      if (veces < MAX_ENTREGAS) {
        pendientes.push(siguiente!);
      } else {
        // Como el vigilante: el primer paso que no esté HECHO.
        cuenta.agotados++;
        const { pasos } = (await leerReserva(datos, m.reservaId))!;
        const paso = (["cupo", "cobro", "guia"] as const).find((p) => pasos[p].estado !== "HECHO");
        await mundo.cola.enviar(mensaje(m.reservaId, paso ?? "aviso"), 0);
      }
    }
  }
}
