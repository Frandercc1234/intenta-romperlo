import { id } from "@intenta-romperlo/compartido";
import { z } from "zod";
import { crearDatos } from "../datos/cliente.ts";
import { crearProveedor, type Proveedor, type Respuesta } from "./proveedor.ts";

const clave = z.union([
  z.templateLiteral([id, ":cobro"]),
  z.templateLiteral([id, ":cobro:", z.uuid()]),
]);

const entrada = z.discriminatedUnion("operacion", [
  z.strictObject({
    operacion: z.literal("cobrar"),
    clave,
    monto: z.int().positive(),
    simularCaida: z.boolean(),
  }),
  z.strictObject({ operacion: z.literal("reembolsar"), clave }),
]);

export async function manejar(proveedor: Proveedor, evento: unknown): Promise<Respuesta> {
  const datos = entrada.parse(evento);
  return datos.operacion === "cobrar"
    ? proveedor.cobrar(datos.clave, datos.monto, datos.simularCaida)
    : proveedor.reembolsar(datos.clave);
}

let proveedor: Proveedor | undefined;

/** Entrada de la Lambda. El cliente se crea una vez y se reutiliza entre invocaciones. */
export async function handler(evento: unknown): Promise<Respuesta> {
  if (!proveedor) {
    const { TABLA, DYNAMODB_ENDPOINT } = process.env;
    if (!TABLA) throw new Error("Falta la variable TABLA");
    proveedor = crearProveedor(crearDatos(TABLA, DYNAMODB_ENDPOINT));
  }
  return manejar(proveedor, evento);
}
