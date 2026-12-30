import { handle, type LambdaEvent } from "@hono/aws-lambda";
import { crearDatos } from "../datos/cliente.ts";
import { colaSqs } from "../puertos/cola-sqs.ts";
import { crearApp } from "./app.ts";

function appDelEntorno() {
  const { TABLA, COLA_URL, DYNAMODB_ENDPOINT } = process.env;
  if (!TABLA || !COLA_URL) throw new Error("Faltan las variables TABLA o COLA_URL");
  return crearApp({
    datos: crearDatos(TABLA, DYNAMODB_ENDPOINT),
    cola: colaSqs(COLA_URL),
    ahora: () => new Date(),
  });
}

let atender: ReturnType<typeof handle> | undefined;

/** Lo que falle antes de llegar a la app responde igual que dentro de ella. */
const noDisponible = {
  statusCode: 503,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify({ error: { codigo: "NO_DISPONIBLE" } }),
};

/** El adaptador no puede armar un GET con cuerpo: contestaría por su cuenta, fuera de la app. */
function sinCuerpoEnGet(evento: LambdaEvent): LambdaEvent {
  const metodo = "http" in evento.requestContext ? evento.requestContext.http.method : "";
  return metodo === "GET" || metodo === "HEAD" ? { ...evento, body: null } : evento;
}

/** Entrada de la Lambda. La app y sus clientes se crean una vez y se reutilizan. */
export async function handler(evento: LambdaEvent) {
  try {
    atender ??= handle(appDelEntorno());
    return await atender(sinCuerpoEnGet(evento));
  } catch (error) {
    console.error(error);
    return noDisponible;
  }
}
