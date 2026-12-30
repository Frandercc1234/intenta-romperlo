import { describe, expect, it } from "vitest";
import { CASOS, revisar, type Obtenido } from "../src/local/humo-casos.ts";

const bien: Obtenido = {
  estado: "CONFIRMADA",
  cobros: 1,
  devoluciones: 0,
  capturados: 1,
  avisoAntes: "HECHO",
  aviso: "HECHO",
  cupos: 9,
  unaReserva: true,
  peticionesRepetidas: 0,
  reintentos: 0,
  duracionMs: 3000,
};

/** Lo que dice la sección 13 para cada caso. */
const ESPERADO: Record<string, Partial<Obtenido>> = {
  "sin sabotaje, con defensas": {},
  "DOBLE_CLIC, con defensas": { peticionesRepetidas: 1 },
  "COBRO_CAE, con defensas": {
    estado: "CANCELADA",
    devoluciones: 1,
    capturados: 0,
    aviso: "PENDIENTE",
    avisoAntes: "PENDIENTE",
    cupos: 10,
    reintentos: 3,
    duracionMs: 16_000,
  },
  "AVISOS_APAGADOS, con defensas": { avisoAntes: "EN_ESPERA", reintentos: 3 },
  "sin sabotaje, sin defensas": {},
  "DOBLE_CLIC, sin defensas": { cobros: 2, capturados: 2, peticionesRepetidas: 1 },
  "COBRO_CAE, sin defensas": {
    estado: "CANCELADA",
    cobros: 3,
    capturados: 3,
    aviso: "PENDIENTE",
    avisoAntes: "PENDIENTE",
    reintentos: 3,
    duracionMs: 16_000,
  },
  "AVISOS_APAGADOS, sin defensas": { aviso: "FALLIDO", avisoAntes: "FALLIDO" },
};

describe("casos de la prueba de humo", () => {
  it("son los 8: sin sabotaje y cada sabotaje, con y sin defensas", () => {
    expect(CASOS.map((c) => c.nombre)).toEqual(Object.keys(ESPERADO));
  });

  it.each(Object.keys(ESPERADO))("%s: acepta lo que dice la sección 13", (nombre) => {
    const caso = CASOS.find((c) => c.nombre === nombre)!;

    expect(revisar(caso, { ...bien, ...ESPERADO[nombre] })).toEqual([]);
  });

  it.each([
    ["sin sabotaje, con defensas", "estado", "CANCELADA"],
    ["sin sabotaje, con defensas", "cobros", 2],
    ["sin sabotaje, con defensas", "cupos", 10],
    ["sin sabotaje, con defensas", "aviso", "PENDIENTE"],
    ["DOBLE_CLIC, con defensas", "unaReserva", false],
    ["DOBLE_CLIC, con defensas", "peticionesRepetidas", 0],
    ["COBRO_CAE, con defensas", "capturados", 1],
    ["COBRO_CAE, con defensas", "devoluciones", 0],
    // Con un corte de 1 s en vez de 3 la caída tarda 10 s.
    ["COBRO_CAE, con defensas", "duracionMs", 10_500],
    ["AVISOS_APAGADOS, con defensas", "avisoAntes", "HECHO"],
    ["COBRO_CAE, sin defensas", "cobros", 2],
    ["AVISOS_APAGADOS, sin defensas", "aviso", "HECHO"],
  ] as const)("%s: rechaza %s = %s", (nombre, campo, valor) => {
    const caso = CASOS.find((c) => c.nombre === nombre)!;

    const fallos = revisar(caso, { ...bien, ...ESPERADO[nombre], [campo]: valor });

    expect(fallos).toHaveLength(1);
    expect(fallos[0]).toContain(campo);
  });
});
