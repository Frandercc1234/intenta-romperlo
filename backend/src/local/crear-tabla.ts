import { ResourceInUseException } from "@aws-sdk/client-dynamodb";
import { crearDatos } from "../datos/cliente.ts";
import { crearTabla } from "../datos/tabla.ts";

// Siempre contra DynamoDB Local: este script nunca toca AWS.
const endpoint = process.env.DYNAMODB_ENDPOINT || "http://localhost:8000";
const tabla = process.env.TABLA ?? "intenta-romperlo";

try {
  await crearTabla(crearDatos(tabla, endpoint));
  console.log(`Tabla ${tabla} creada en ${endpoint}`);
} catch (error) {
  if (!(error instanceof ResourceInUseException)) throw error;
  console.log(`La tabla ${tabla} ya existe en ${endpoint}`);
}
