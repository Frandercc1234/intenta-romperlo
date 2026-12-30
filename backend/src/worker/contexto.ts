import type { Datos } from "../datos/cliente.ts";
import type { Cola } from "../puertos/cola.ts";
import type { ProveedorPagos } from "../puertos/proveedor-pagos.ts";

export interface Contexto {
  datos: Datos;
  cola: Cola;
  proveedor: ProveedorPagos;
  ahora: () => Date;
}
