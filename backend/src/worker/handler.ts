import { mensajeCola, type MensajeCola } from "@intenta-romperlo/compartido";
import { crearDatos } from "../datos/cliente.ts";
import { colaSqs } from "../puertos/cola-sqs.ts";
import { proveedorLambda } from "../puertos/proveedor-lambda.ts";
import type { Contexto } from "./contexto.ts";
import { procesar } from "./procesar.ts";

export interface EventoSqs {
  Records: { messageId: string; body: string }[];
}

/** Devuelve los mensajes fallidos para que SQS los entregue otra vez (y al final a la DLQ). */
export async function manejar(
  procesarMensaje: (mensaje: MensajeCola) => Promise<void>,
  evento: EventoSqs,
): Promise<{ batchItemFailures: { itemIdentifier: string }[] }> {
  const batchItemFailures: { itemIdentifier: string }[] = [];
  for (const { messageId, body } of evento.Records) {
    try {
      await procesarMensaje(mensajeCola.parse(JSON.parse(body)));
    } catch (error) {
      console.error(error);
      batchItemFailures.push({ itemIdentifier: messageId });
    }
  }
  return { batchItemFailures };
}

function contextoDelEntorno(): Contexto {
  const { TABLA, COLA_URL, PROVEEDOR_ARN, DYNAMODB_ENDPOINT } = process.env;
  if (!TABLA || !COLA_URL || !PROVEEDOR_ARN) {
    throw new Error("Faltan las variables TABLA, COLA_URL o PROVEEDOR_ARN");
  }
  return {
    datos: crearDatos(TABLA, DYNAMODB_ENDPOINT),
    cola: colaSqs(COLA_URL),
    proveedor: proveedorLambda(PROVEEDOR_ARN),
    ahora: () => new Date(),
  };
}

let contexto: Contexto | undefined;

/** Entrada de la Lambda. Los clientes se crean una vez y se reutilizan. */
export async function handler(evento: EventoSqs) {
  const listo = (contexto ??= contextoDelEntorno());
  return manejar((mensaje) => procesar(listo, mensaje), evento);
}
