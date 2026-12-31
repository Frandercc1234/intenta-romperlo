import type { CodigoEvento, CodigoMensaje, Sabotaje } from "@intenta-romperlo/compartido";

/** Lo que tienen que traer `es.ts` y `en.ts`. Si a uno le falta una clave, no compila. */
export interface Textos {
  titulo: string;
  frase: string;
  idioma: string;
  elige: string;
  mira: string;
  quitar: string;
  quitarQue: string;
  conDefensas: string;
  sinDefensas: string;
  tour: string;
  atacar: string;
  sinAtacar: string;
  reservando: string;
  cupos: (quedan: number) => string;
  vacio: string;
  listo: string;
  otraPestana: string;
  autor: { texto: string; cv: string; urlCv: string };
  verCodigo: string;
  verPrueba: string;
  banco: string;
  sinCobros: string;
  registro: string;
  letrero: {
    ataques: (ataques: number, reservas: string, total: number) => string;
    cobrosDobles: (n: number) => string;
    reservasPerdidas: (n: number) => string;
  };
  pasos: { cupo: string; cobro: string; guia: string; aviso: string };
  estadoPaso: {
    pend: string;
    curso: string;
    ok: string;
    mal: string;
    espera: string;
    deshecho: string;
  };
  intento: (n: number) => string;
  sabotajes: Record<Sabotaje, { nombre: string; que: string }>;
  comprobante: {
    numero: (n: number) => string;
    cobrado: string;
    deMas: string;
    sinDevolver: string;
    devuelto: string;
  };
  eventos: Record<CodigoEvento, (intento: number) => string>;
  contando: string;
  mensajes: Record<CodigoMensaje, (cobros: number) => string>;
  notaSin: string;
  repetirConDefensas: string;
  verSinDefensas: string;
  otraVez: string;
  encender: string;
  reintentar: string;
  comparacion: {
    titulo: string;
    sin: string;
    con: string;
    cobros: string;
    devueltos: string;
    reserva: string;
    aviso: string;
    reservas: { perdida: string; cancelada: string; confirmada: string };
    avisos: { ok: string; espera: string; mal: string; no: string };
  };
  problemas: Record<
    "red" | "limite" | "cupos" | "lento" | "pausada" | "pausadaSinLeer",
    { texto: string; boton: string }
  >;
  pausa: { titulo: string; texto: string; video: { nombre: string; texto: string } };
  como: {
    titulo: string;
    defensas: { titulo: string; texto: string }[];
    ruta: { nombre: string; con: string }[];
  };
  pie: { legal: string; codigo: string; portafolio: string };
}
