import { ConflictoPersistente } from "../datos/transaccion.ts";
import type { Proveedor } from "../proveedor/proveedor.ts";
import {
  ESPERA_COBRO_MS,
  ESPERA_REEMBOLSO_MS,
  ProveedorOcupado,
  TiempoAgotado,
  type ProveedorPagos,
} from "./proveedor-pagos.ts";

/** El proveedor en el mismo proceso, con los mismos tres fallos que la versión Lambda. */
export function proveedorEnMemoria(
  proveedor: Proveedor,
  { cobroMs = ESPERA_COBRO_MS, reembolsoMs = ESPERA_REEMBOLSO_MS } = {},
): ProveedorPagos {
  return {
    cobrar: (clave, monto, simularCaida) =>
      conEspera(proveedor.cobrar(clave, monto, simularCaida), cobroMs),
    reembolsar: (clave) => conEspera(proveedor.reembolsar(clave), reembolsoMs),
  };
}

async function conEspera<T>(llamada: Promise<T>, ms: number): Promise<T> {
  let reloj: NodeJS.Timeout | undefined;
  const agotado = new Promise<never>((_listo, fallar) => {
    reloj = setTimeout(() => fallar(new TiempoAgotado()), ms);
  });
  try {
    return await Promise.race([llamada, agotado]);
  } catch (error) {
    if (error instanceof ConflictoPersistente) throw new ProveedorOcupado();
    throw error;
  } finally {
    clearTimeout(reloj);
  }
}
