import type { Sabotaje } from "@intenta-romperlo/compartido";

export interface Obtenido {
  estado: string;
  cobros: number;
  devoluciones: number;
  capturados: number;
  /** El paso `aviso` al salir el reporte, antes de encender nada. */
  avisoAntes: string;
  aviso: string;
  cupos: number;
  unaReserva: boolean;
  peticionesRepetidas: number;
  reintentos: number;
  duracionMs: number;
}

export interface Caso {
  nombre: string;
  sabotajes: Sabotaje[];
  defensas: boolean;
  /** Lo que tiene que dar, según la sección 13. */
  igual: Partial<Obtenido>;
  minimo?: Partial<Record<"peticionesRepetidas" | "duracionMs", number>>;
}

const confirmada = { estado: "CONFIRMADA", cobros: 1, devoluciones: 0, capturados: 1, cupos: 9 };
const avisada = { avisoAntes: "HECHO", aviso: "HECHO" };
const sinAviso = { avisoAntes: "PENDIENTE", aviso: "PENDIENTE" };
// Esperas de la cola (1 + 2 + 4 s) más tres cortes de 3 s. Con un corte más corto no llega.
const caida = { estado: "CANCELADA", ...sinAviso, reintentos: 3 };
const minimoCaida = { duracionMs: 15_000 };

export const CASOS: Caso[] = [
  {
    nombre: "sin sabotaje, con defensas",
    sabotajes: [],
    defensas: true,
    igual: { ...confirmada, ...avisada },
  },
  {
    nombre: "DOBLE_CLIC, con defensas",
    sabotajes: ["DOBLE_CLIC"],
    defensas: true,
    igual: { ...confirmada, ...avisada, unaReserva: true },
    minimo: { peticionesRepetidas: 1 },
  },
  {
    nombre: "COBRO_CAE, con defensas",
    sabotajes: ["COBRO_CAE"],
    defensas: true,
    igual: { ...caida, cobros: 1, devoluciones: 1, capturados: 0, cupos: 10 },
    minimo: minimoCaida,
  },
  {
    nombre: "AVISOS_APAGADOS, con defensas",
    sabotajes: ["AVISOS_APAGADOS"],
    defensas: true,
    // Después de encenderlos, el aviso tiene que salir.
    igual: { ...confirmada, avisoAntes: "EN_ESPERA", aviso: "HECHO" },
  },
  {
    nombre: "sin sabotaje, sin defensas",
    sabotajes: [],
    defensas: false,
    igual: { ...confirmada, ...avisada },
  },
  {
    nombre: "DOBLE_CLIC, sin defensas",
    sabotajes: ["DOBLE_CLIC"],
    defensas: false,
    igual: { ...confirmada, ...avisada, cobros: 2, capturados: 2, unaReserva: true },
  },
  {
    nombre: "COBRO_CAE, sin defensas",
    sabotajes: ["COBRO_CAE"],
    defensas: false,
    igual: { ...caida, cobros: 3, devoluciones: 0, capturados: 3, cupos: 9 },
    minimo: minimoCaida,
  },
  {
    nombre: "AVISOS_APAGADOS, sin defensas",
    sabotajes: ["AVISOS_APAGADOS"],
    defensas: false,
    igual: { ...confirmada, avisoAntes: "FALLIDO", aviso: "FALLIDO" },
  },
];

/** Las diferencias entre lo obtenido y lo esperado; vacío si todo coincide. */
export function revisar({ igual, minimo = {} }: Caso, obtenido: Obtenido): string[] {
  const fallos: string[] = [];
  for (const [campo, esperado] of Object.entries(igual)) {
    const real = obtenido[campo as keyof Obtenido];
    if (real !== esperado) fallos.push(`${campo}: esperaba ${esperado} y salió ${real}`);
  }
  for (const [campo, esperado] of Object.entries(minimo)) {
    const real = obtenido[campo as keyof typeof minimo];
    if (real < esperado) fallos.push(`${campo}: esperaba al menos ${esperado} y salió ${real}`);
  }
  return fallos;
}
