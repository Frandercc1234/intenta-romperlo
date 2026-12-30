import { crearDatos } from "../datos/cliente.ts";
import { colaSqs } from "../puertos/cola-sqs.ts";
import { rescatar, type Dependencias } from "./rescatar.ts";

function dependenciasDelEntorno(): Dependencias {
  const { TABLA, COLA_URL, DYNAMODB_ENDPOINT } = process.env;
  if (!TABLA || !COLA_URL) throw new Error("Faltan las variables TABLA o COLA_URL");
  return {
    datos: crearDatos(TABLA, DYNAMODB_ENDPOINT),
    cola: colaSqs(COLA_URL),
    ahora: () => new Date(),
  };
}

let dependencias: Dependencias | undefined;

/** Entrada de la Lambda, cada hora. Los clientes se crean una vez y se reutilizan. */
export async function handler() {
  await rescatar((dependencias ??= dependenciasDelEntorno()));
}
