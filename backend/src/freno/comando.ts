import { createInterface } from "node:readline/promises";
import { ApiGatewayV2Client } from "@aws-sdk/client-apigatewayv2";
import { quitar } from "./quitar.ts";

// `npm run freno:quitar`: usa las credenciales locales de AWS.
const { API_ID } = process.env;
if (!API_ID) {
  console.error("Falta la variable API_ID: es la salida ApiId de `cdk deploy`.");
  process.exit(1);
}

const lector = createInterface({ input: process.stdin, output: process.stdout });
try {
  const quitado = await quitar({
    cliente: new ApiGatewayV2Client({ region: "us-east-2" }),
    apiId: API_ID,
    decir: console.log,
    preguntar: (pregunta) => lector.question(pregunta),
  });
  if (!quitado) process.exitCode = 1;
} finally {
  lector.close();
}
