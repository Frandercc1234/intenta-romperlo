import { SABOTAJES, type MensajeCola, type Sabotaje } from "@intenta-romperlo/compartido";
import { describe, expect, it } from "vitest";
import { leerReserva } from "../../src/datos/reservas.ts";
import { crearSesion } from "../../src/datos/sesiones.ts";
import { procesar } from "../../src/worker/procesar.ts";
import { tablaDePrueba } from "./ayudas.ts";
import {
  Corte,
  cortando,
  crearMundo,
  foto,
  MAX_ENTREGAS,
  mensaje,
  midiendoContador,
  type Mundo,
} from "./mundo.ts";
import { reservarSinDefensas } from "./sin-defensas-mundo.ts";

const datos = tablaDePrueba();
const SEMILLA = Number(process.env.SEMILLA || 20261230);
const RESERVAS = 100;
const DE_COBRO: Sabotaje[] = ["DOBLE_CLIC", "COBRO_CAE"];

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

describe("simulación sin defensas", () => {
  it(`${RESERVAS} reservas con sabotajes de cobro: el daño aparece en todas`, async () => {
    const suerte = azar(SEMILLA);
    const cuenta = { entregas: 0, cortes: 0, perdidos: 0, duplicados: 0, danadas: 0 };
    try {
      const mundo = crearMundo(datos);
      const contado = await midiendoContador(datos);
      const sesiones: string[] = [];
      for (let i = 0; i < 10; i++) sesiones.push((await crearSesion(datos)).sesionId);

      const reservas = [];
      for (let i = 0; i < RESERVAS; i++) {
        const sesionId = sesiones[i % sesiones.length]!;
        const elegidos = SABOTAJES.filter(() => suerte() < 0.4);
        // Siempre al menos un sabotaje de cobro.
        const sabotajes = elegidos.some((s) => DE_COBRO.includes(s))
          ? elegidos
          : [...elegidos, DE_COBRO[Math.floor(suerte() * 2)]!];
        const { reservaId } = await reservarSinDefensas(mundo, { sabotajes, sesionId });
        reservas.push({ reservaId, sesionId, sabotajes });
      }

      const revuelto = cortando(mundo, () => suerte() < 0.08);
      const perdieron = await entregar(mundo, revuelto.mundo, suerte, cuenta);
      cuenta.cortes = revuelto.cuenta.cortes;
      cuenta.perdidos = perdieron.size;

      for (const { reservaId, sesionId, sabotajes } of reservas) {
        const final = await foto(mundo, reservaId);
        const donde = `reserva ${reservaId} ${sabotajes.join("+")}: ${JSON.stringify(final)}`;
        const seCae = sabotajes.includes("COBRO_CAE");
        expect(final.estado, donde).toBe(seCae ? "CANCELADA" : "CONFIRMADA");
        expect(final.auditada, donde).toBe(true);
        expect(final.movimientos, donde).not.toContain("DEVOLUCION");
        expect(new Set(final.eventos).size, donde).toBe(final.eventos.length);
        // Confirmada o abandonada, cada reserva sigue ocupando su cupo.
        const deLaSesion = reservas.filter((r) => r.sesionId === sesionId).length;
        expect(final.cupos, donde).toBe(10 - deLaSesion);
        const cargosDeMas = final.movimientos.length - (seCae ? 0 : 1);
        if (cargosDeMas > 0) cuenta.danadas++;
        if (!perdieron.has(reservaId)) {
          expect(cargosDeMas, donde).toBeGreaterThanOrEqual(seCae ? 3 : 1);
        }
      }
      expect(await contado()).toEqual({
        reservas: 0,
        ataques: 0,
        cobrosDobles: 0,
        reservasPerdidas: 0,
      });
      expect(cuenta.cortes).toBeGreaterThan(RESERVAS);
      expect(cuenta.duplicados).toBeGreaterThan(RESERVAS / 2);
      expect(cuenta.perdidos).toBeLessThan(RESERVAS / 5);
    } catch (error) {
      console.error(`Falló la simulación. Para repetirla: SEMILLA=${SEMILLA}`);
      throw error;
    }
    console.log(`Sin defensas, semilla ${SEMILLA}: ${JSON.stringify(cuenta)}`);
  }, 600_000);
});

/** Orden revuelto, duplicados y cortes. Devuelve las reservas que perdieron algún mensaje. */
async function entregar(
  mundo: Mundo,
  conCortes: Mundo,
  suerte: () => number,
  cuenta: { entregas: number; duplicados: number },
) {
  const fallidas = new Map<MensajeCola, number>();
  const repetidos = new Set<MensajeCola>();
  const perdieron = new Set<string>();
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
        perdieron.add(m.reservaId);
        const { pasos } = (await leerReserva(datos, m.reservaId))!;
        const paso = (["cupo", "cobro", "guia"] as const).find((p) => pasos[p].estado !== "HECHO");
        await mundo.cola.enviar(mensaje(m.reservaId, paso ?? "aviso"), 0);
      }
    }
  }
  return perdieron;
}
