import { serve } from "@hono/node-server";
import { crearDatos } from "../datos/cliente.ts";
import { crearTabla } from "../datos/tabla.ts";
import { prepararTabla } from "./preparar-tabla.ts";
import { crearLocal } from "./servidor.ts";

// Siempre contra DynamoDB Local: el modo local nunca toca AWS.
const endpoint = process.env.DYNAMODB_ENDPOINT || "http://localhost:8000";
const datos = crearDatos(process.env.TABLA || "intenta-romperlo", endpoint);
const origen = process.env.WEB_ORIGIN || "http://localhost:5173";
const puerto = 3000;

await prepararTabla(() => crearTabla(datos));

const { app, vigilar } = crearLocal(datos, origen);
// Una sola vez al arrancar. Si falla, la API sirve igual.
vigilar().catch((error: unknown) => console.error(error));
// Solo en esta máquina, como DynamoDB Local.
serve({ fetch: app.fetch, port: puerto, hostname: "127.0.0.1" }, () => {
  console.log(`API en http://localhost:${puerto} con DynamoDB Local en ${endpoint}`);
});
