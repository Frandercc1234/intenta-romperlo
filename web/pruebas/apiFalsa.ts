import type { CodigoEvento, Paso, Reporte, Reserva } from "@intenta-romperlo/compartido";
import { vi } from "vitest";
import type { Api, Vista } from "../src/api/cliente.ts";

const FECHA = "2026-12-30T12:00:00.000Z";

type Cambios = Partial<Omit<Reserva, "pasos">> & {
  pasos?: Partial<Record<Paso, Reserva["pasos"][Paso]["estado"]>>;
  eventos?: CodigoEvento[];
  cobros?: Vista["cobros"][number]["estado"][];
  reporte?: Partial<Reporte> | null;
};

/** Una respuesta de `GET /reservas/:id`. Sin cambios, una reserva recién creada. */
export function vista(cambios: Cambios = {}): Vista {
  const { pasos = {}, eventos = [], cobros = [], reporte = null, ...resto } = cambios;
  const paso = (p: Paso) => ({ estado: pasos[p] ?? "PENDIENTE", intentos: 0 });
  const reserva: Reserva = {
    reservaId: "r1",
    sesionId: "s1",
    estado: "EN_PROCESO",
    sabotajes: [],
    defensas: true,
    avisosApagados: false,
    prueba: false,
    pasos: { cupo: paso("cupo"), cobro: paso("cobro"), guia: paso("guia"), aviso: paso("aviso") },
    monto: 85,
    creadaEn: FECHA,
    expira: 0,
    ...resto,
  };
  return {
    reserva,
    eventos: eventos.map((codigo) => ({ codigo, paso: "cupo", fecha: FECHA })),
    cobros: cobros.map((estado) => ({ estado, monto: 85, fecha: FECHA })),
    reporte: reporte && {
      defensas: reserva.defensas,
      estado: "CONFIRMADA",
      cobrosHechos: 1,
      cobrosReembolsados: 0,
      peticionesRepetidas: 0,
      reintentos: 0,
      avisoEnviado: true,
      duracionMs: 3000,
      ...reporte,
    },
  };
}

export const confirmada = (cambios: Cambios = {}) =>
  vista({
    estado: "CONFIRMADA",
    pasos: { cupo: "HECHO", cobro: "HECHO", guia: "HECHO", aviso: "HECHO" },
    cobros: ["CAPTURADO"],
    reporte: {},
    ...cambios,
  });

/** Una API que responde al momento. Cada prueba cambia lo que necesite. */
export function apiFalsa() {
  let reservas = 0;
  return {
    crearSesion: vi.fn<Api["crearSesion"]>(async () => ({
      sesionId: "s1",
      cuposDisponibles: 10,
    })),
    leerSesion: vi.fn<Api["leerSesion"]>(async (sesionId) => ({
      sesionId,
      cuposDisponibles: 9,
    })),
    reservar: vi.fn<Api["reservar"]>(async () => ({ reservaId: `r${++reservas}` })),
    verReserva: vi.fn<Api["verReserva"]>(async () => vista()),
    encenderAvisos: vi.fn<Api["encenderAvisos"]>(async () => {}),
    alcanzable: vi.fn<Api["alcanzable"]>(async () => true),
    contador: vi.fn<Api["contador"]>(async () => ({
      reservas: 3,
      ataques: 2,
      cobrosDobles: 0,
      reservasPerdidas: 0,
    })),
  };
}
