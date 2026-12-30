import { SABOTAJES, type Sabotaje } from "@intenta-romperlo/compartido";

const NOMBRES: Record<Sabotaje, string> = {
  DOBLE_CLIC: "doble",
  COBRO_CAE: "cobro",
  AVISOS_APAGADOS: "avisos",
};

export interface Ataque {
  /** `null` si el enlace no trae ninguno conocido: queda la elección inicial. */
  sabotajes: Sabotaje[] | null;
  sinDefensas: boolean;
}

/** Lee `?ataque=cobro,avisos&defensas=no`. Lo que no conoce, lo ignora. Solo prepara el panel. */
export function leerAtaque(busqueda: string): Ataque {
  const url = new URLSearchParams(busqueda);
  const pedidos = url
    .getAll("ataque")
    .flatMap((valor) => valor.split(","))
    .map((nombre) => nombre.trim());
  const sabotajes = SABOTAJES.filter((s) => pedidos.includes(NOMBRES[s]));
  return {
    sabotajes: sabotajes.length > 0 ? sabotajes : null,
    sinDefensas: url.getAll("defensas").includes("no"),
  };
}
