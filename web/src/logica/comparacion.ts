import type { EstadoPaso, Sabotaje } from "@intenta-romperlo/compartido";
import type { Vista } from "../api/cliente.ts";

export interface Resultado {
  sabotajes: Sabotaje[];
  cobros: number;
  devueltos: number;
  reserva: "perdida" | "cancelada" | "confirmada";
  aviso: "ok" | "espera" | "mal" | "no";
}
export interface Resultados {
  sin?: Resultado;
  con?: Resultado;
}

const AVISO: Partial<Record<EstadoPaso, Resultado["aviso"]>> = {
  HECHO: "ok",
  EN_ESPERA: "espera",
  FALLIDO: "mal",
};

/** Solo para una vista que ya tiene reporte. */
export function resultadoDe({ reserva, reporte }: Vista): Resultado {
  const { estado, cobrosHechos, cobrosReembolsados } = reporte!;
  return {
    sabotajes: reserva.sabotajes,
    cobros: cobrosHechos,
    devueltos: cobrosReembolsados,
    reserva:
      estado === "CONFIRMADA"
        ? "confirmada"
        : cobrosHechos > cobrosReembolsados
          ? "perdida"
          : "cancelada",
    aviso:
      estado === "CONFIRMADA" && reserva.pasos.aviso.estado === "PENDIENTE"
        ? "espera"
        : (AVISO[reserva.pasos.aviso.estado] ?? "no"),
  };
}

const firma = ({ sabotajes }: Resultado) => [...sabotajes].sort().join();

/** La comparación solo tiene sentido si fue el mismo ataque. */
export function comparables({ sin, con }: Resultados): [Resultado, Resultado] | null {
  if (!sin || !con || sin.sabotajes.length === 0 || firma(sin) !== firma(con)) return null;
  return [sin, con];
}
