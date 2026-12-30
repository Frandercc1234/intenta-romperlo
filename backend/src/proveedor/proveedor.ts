import { setTimeout as esperar } from "node:timers/promises";
import type { EstadoCobro } from "@intenta-romperlo/compartido";
import type { Datos } from "../datos/cliente.ts";
import { anular, capturar, devolver, leerCobro } from "../datos/cobros.ts";

/** El worker corta a los 3 s y se queda sin saber si cobró. */
const ESPERA_CAIDA_MS = 5000;

export interface Respuesta {
  estado: EstadoCobro;
  repetido: boolean;
}

export interface Proveedor {
  cobrar(clave: string, monto: number, simularCaida: boolean): Promise<Respuesta>;
  reembolsar(clave: string): Promise<Respuesta>;
}

export function crearProveedor(
  datos: Datos,
  { esperarCaida = () => esperar(ESPERA_CAIDA_MS) }: { esperarCaida?: () => Promise<unknown> } = {},
): Proveedor {
  async function estadoGuardado(clave: string): Promise<Respuesta> {
    const cobro = await leerCobro(datos, clave);
    if (!cobro) throw new Error("La condición falló pero el cobro no existe");
    return { estado: cobro.estado, repetido: true };
  }

  return {
    async cobrar(clave, monto, simularCaida) {
      const respuesta: Respuesta = (await capturar(datos, clave, monto))
        ? { estado: "CAPTURADO", repetido: false }
        : await estadoGuardado(clave);
      // Siempre después de guardar, también si el cobro ya existía.
      if (simularCaida) await esperarCaida();
      return respuesta;
    },

    async reembolsar(clave) {
      // Si otro escribe entre la lectura y la transacción, se vuelve a leer. El estado solo
      // avanza (sin cobro, CAPTURADO, REEMBOLSADO o ANULADO), así que el ciclo termina.
      for (;;) {
        const cobro = await leerCobro(datos, clave);
        if (!cobro) {
          if (await anular(datos, clave)) return { estado: "ANULADO", repetido: false };
        } else if (cobro.estado === "CAPTURADO") {
          if (await devolver(datos, clave, cobro.monto)) {
            return { estado: "REEMBOLSADO", repetido: false };
          }
        } else {
          return { estado: cobro.estado, repetido: true };
        }
      }
    },
  };
}
