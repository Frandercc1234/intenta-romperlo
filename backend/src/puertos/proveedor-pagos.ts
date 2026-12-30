import type { Respuesta } from "../proveedor/proveedor.ts";

/** Cuánto espera el worker cada respuesta. */
export const ESPERA_COBRO_MS = 3000;
export const ESPERA_REEMBOLSO_MS = 5000;

/** El proveedor no contestó a tiempo: no se sabe si cobró. */
export class TiempoAgotado extends Error {
  override name = "TiempoAgotado";
}

/** No es una falla del banco: no hubo sitio para atender la llamada. */
export class ProveedorOcupado extends Error {
  override name = "ProveedorOcupado";
}

/** Cualquier otro error que lancen estas llamadas es inesperado. */
export interface ProveedorPagos {
  cobrar(clave: string, monto: number, simularCaida: boolean): Promise<Respuesta>;
  reembolsar(clave: string): Promise<Respuesta>;
}
