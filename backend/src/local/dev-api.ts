import { ResourceInUseException } from "@aws-sdk/client-dynamodb";
import { serve } from "@hono/node-server";
import { crearDatos } from "../datos/cliente.ts";
import { crearTabla } from "../datos/tabla.ts";
import { crearLocal } from "./servidor.ts";

// Siempre contra DynamoDB Local: el modo local nunca toca AWS.
const endpoint = process.env.DYNAMODB_ENDPOINT || "http://localhost:8000";
const datos = crearDatos(process.env.TABLA || "intenta-romperlo", endpoint);
const origen = process.env.WEB_ORIGIN || "http://localhost:5173";
const puerto = 3000;

await crearTabla(datos).catch((error: unknown) => {
  if (!(error instanceof ResourceInUseException)) throw error;
});

const { app } = crearLocal(datos, origen);
// Solo en esta máquina, como DynamoDB Local.
serve({ fetch: app.fetch, port: puerto, hostname: "127.0.0.1" }, () => {
  console.log(`API en http://localhost:${puerto} con DynamoDB Local en ${endpoint}`);
});
