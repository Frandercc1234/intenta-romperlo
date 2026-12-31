import { ApiGatewayV2Client } from "@aws-sdk/client-apigatewayv2";
import { frenar } from "./api.ts";

let cliente: ApiGatewayV2Client | undefined;

/** Entrada de la Lambda: cualquier mensaje del tema del freno apaga la API. */
export async function handler() {
  const { API_ID } = process.env;
  if (!API_ID) throw new Error("Falta la variable API_ID");
  await frenar((cliente ??= new ApiGatewayV2Client({})), API_ID, true);
  console.log("Freno puesto: la API quedó apagada.");
}
