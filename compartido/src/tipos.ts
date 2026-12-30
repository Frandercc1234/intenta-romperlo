import type {
  CODIGOS_ERROR,
  CODIGOS_EVENTO,
  CODIGOS_MENSAJE,
  ESTADOS_COBRO,
  ESTADOS_PASO,
  ESTADOS_RESERVA,
  MOTIVOS_CANCELACION,
  PASOS,
  PASOS_MENSAJE,
  SABOTAJES,
  TIPOS_MOVIMIENTO,
} from "./codigos.ts";

export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];
export type EstadoPaso = (typeof ESTADOS_PASO)[number];
export type Paso = (typeof PASOS)[number];
export type PasoMensaje = (typeof PASOS_MENSAJE)[number];
export type Sabotaje = (typeof SABOTAJES)[number];
export type MotivoCancelacion = (typeof MOTIVOS_CANCELACION)[number];
export type EstadoCobro = (typeof ESTADOS_COBRO)[number];
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];
export type CodigoEvento = (typeof CODIGOS_EVENTO)[number];
export type CodigoError = (typeof CODIGOS_ERROR)[number];
export type CodigoMensaje = (typeof CODIGOS_MENSAJE)[number];

export interface Reserva {
  reservaId: string;
  sesionId: string;
  estado: EstadoReserva;
  motivoCancelacion?: MotivoCancelacion;
  sabotajes: Sabotaje[];
  defensas: boolean;
  avisosApagados: boolean;
  prueba: boolean;
  pasos: Record<Paso, { estado: EstadoPaso; intentos: number }>;
  monto: number;
  creadaEn: string;
  activa?: "1";
  auditada?: true;
  expira: number;
}

export interface Evento {
  codigo: CodigoEvento;
  paso: Paso;
  intento?: number;
  fecha: string;
}

export interface Cobro {
  estado: EstadoCobro;
  monto: number;
  fecha: string;
}

export interface Movimiento {
  tipo: TipoMovimiento;
  monto: number;
  fecha: string;
}

export interface Reporte {
  defensas: boolean;
  estado: "CONFIRMADA" | "CANCELADA";
  cobrosHechos: number;
  cobrosReembolsados: number;
  peticionesRepetidas: number;
  reintentos: number;
  avisoEnviado: boolean;
  duracionMs: number;
}
