import type { ApiGatewayV2Client } from "@aws-sdk/client-apigatewayv2";
import { frenar } from "./api.ts";

export interface Quitar {
  cliente: ApiGatewayV2Client;
  apiId: string;
  decir: (texto: string) => void;
  preguntar: (pregunta: string) => Promise<string>;
}

/** Enciende la API otra vez, solo si quien la quita confirma que ya miró el gasto. */
export async function quitar({ cliente, apiId, decir, preguntar }: Quitar): Promise<boolean> {
  decir("Antes de quitar el freno, revisa el gasto del mes en la consola de AWS (Billing).");
  decir("AWS manda cada alerta una sola vez por mes: este umbral no vuelve a frenar.");
  const respuesta = await preguntar("¿Ya lo revisaste y quieres encender la API? (si/no) ");
  if (respuesta.trim().toLowerCase() !== "si") {
    decir("No se cambió nada.");
    return false;
  }
  await frenar(cliente, apiId, false);
  decir("Freno quitado: la API vuelve a responder en unos segundos.");
  return true;
}
