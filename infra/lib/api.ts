import { CorsHttpMethod, HttpApi, HttpStage } from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { ORIGEN_LOCAL } from "./configuracion.ts";

export function crearApi(ambito: Construct, funcion: IFunction, origenWeb: string): HttpApi {
  const api = new HttpApi(ambito, "Api", {
    apiName: "intenta-romperlo",
    createDefaultStage: false,
    // Las rutas viven en Hono: todo va a la misma función.
    defaultIntegration: new HttpLambdaIntegration("Integracion", funcion),
    corsPreflight: {
      allowOrigins: [...new Set([origenWeb, ORIGEN_LOCAL])],
      allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
      allowHeaders: ["content-type", "idempotency-key"],
    },
  });
  // Con un stage con nombre, las rutas no coincidirían: la URL llevaría el nombre delante.
  new HttpStage(ambito, "Stage", {
    httpApi: api,
    stageName: "$default",
    autoDeploy: true,
    throttle: { rateLimit: 20, burstLimit: 100 },
  });
  return api;
}
