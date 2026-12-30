/**
 * Todo lo que cambia entre el worker con defensas y el ingenuo. Los pasos preguntan aquí y no
 * miran `reserva.defensas`.
 */
import { randomUUID } from "node:crypto";
import type { CodigoEvento, EstadoPaso, Reserva } from "@intenta-romperlo/compartido";

export interface Politica {
  claveDeCobro(reservaId: string): string;
  /**
   * Cada mensaje de cobro cobra, aunque el paso ya esté HECHO. Después de cobrar nunca vuelve a
   * leer para empezar de cero: cobraría de más.
   */
  cobraCadaMensaje: boolean;
  /** Qué hacer tras tres tiempos agotados al cobrar. */
  sinRespuesta: "compensar" | "abandonar";
  avisoApagado: {
    intentos: number;
    registraFallos: boolean;
    estado: EstadoPaso;
    evento: CodigoEvento;
  };
  /** `null` audita al momento; un número manda el mensaje `auditar` con esa espera. */
  esperaAuditoria: number | null;
  sumaAlContador: boolean;
}

export const conDefensas: Politica = {
  claveDeCobro: (reservaId) => `${reservaId}:cobro`,
  cobraCadaMensaje: false,
  sinRespuesta: "compensar",
  avisoApagado: {
    intentos: 3,
    registraFallos: true,
    estado: "EN_ESPERA",
    evento: "AVISO_EN_ESPERA",
  },
  esperaAuditoria: null,
  sumaAlContador: true,
};

export const sinDefensas: Politica = {
  claveDeCobro: (reservaId) => `${reservaId}:cobro:${randomUUID()}`,
  cobraCadaMensaje: true,
  sinRespuesta: "abandonar",
  avisoApagado: {
    intentos: 1,
    registraFallos: false,
    estado: "FALLIDO",
    evento: "AVISO_PERDIDO",
  },
  // Deja terminar al segundo mensaje de un doble clic antes del reporte.
  esperaAuditoria: 5,
  sumaAlContador: false,
};

export const politicaDe = ({ defensas }: Reserva) => (defensas ? conDefensas : sinDefensas);
