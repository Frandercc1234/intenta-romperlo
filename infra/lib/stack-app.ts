import { Aws, CfnOutput, Duration, Stack, type StackProps } from "aws-cdk-lib";
import { Rule, Schedule } from "aws-cdk-lib/aws-events";
import { LambdaFunction } from "aws-cdk-lib/aws-events-targets";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { RecursiveLoop } from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { Construct } from "constructs";
import { crearApi } from "./api.ts";
import type { Configuracion } from "./configuracion.ts";
import { crearColas, crearTabla, permitirIndice, permitirTabla } from "./datos.ts";
import { crearFuncion } from "./funcion.ts";
import { crearAlarmas, crearPresupuesto } from "./gasto.ts";

export class StackApp extends Stack {
  constructor(ambito: Construct, id: string, config: Configuracion, props: StackProps) {
    super(ambito, id, props);

    const tabla = crearTabla(this);
    const { trabajo, muertos } = crearColas(this);
    const TABLA = tabla.tableName;
    const COLA_URL = trabajo.queueUrl;

    const proveedor = crearFuncion(this, "Proveedor", {
      codigo: "proveedor/handler.ts",
      segundos: 10,
      environment: { TABLA },
    });
    permitirTabla(tabla, proveedor);

    const worker = crearFuncion(this, "Worker", {
      codigo: "worker/handler.ts",
      segundos: 15,
      environment: { TABLA, COLA_URL, PROVEEDOR_ARN: proveedor.functionArn },
      // Se reenvía mensajes a su propia cola a propósito; AWS lo cortaría a las ~16 vueltas.
      recursiveLoop: RecursiveLoop.ALLOW,
    });
    permitirTabla(tabla, worker);
    // Sin maxConcurrency: impide que Lambda baje a 2 consultas cuando no hay tráfico.
    worker.addEventSource(
      new SqsEventSource(trabajo, { batchSize: 1, reportBatchItemFailures: true }),
    );
    trabajo.grantSendMessages(worker);
    // `grantInvoke` daría además `arn:*`, para versiones que aquí no existen.
    worker.addToRolePolicy(
      new PolicyStatement({
        actions: ["lambda:InvokeFunction"],
        resources: [proveedor.functionArn],
      }),
    );

    const api = crearFuncion(this, "ApiFuncion", {
      codigo: "api/handler.ts",
      segundos: 10,
      environment: { TABLA, COLA_URL },
    });
    permitirTabla(tabla, api);
    trabajo.grantSendMessages(api);
    const http = crearApi(this, api, config.origenWeb);

    const vigilante = crearFuncion(this, "Vigilante", {
      codigo: "vigilante/handler.ts",
      segundos: 120,
      environment: { TABLA, COLA_URL },
      // La hora siguiente ya es el reintento; repetir enseguida podría cobrar dos veces.
      retryAttempts: 0,
    });
    permitirTabla(tabla, vigilante);
    permitirIndice(tabla, vigilante);
    trabajo.grantSendMessages(vigilante);
    new Rule(this, "CadaHora", {
      schedule: Schedule.rate(Duration.hours(1)),
      targets: [new LambdaFunction(vigilante)],
    });

    const freno = crearFuncion(this, "Freno", {
      codigo: "freno/handler.ts",
      segundos: 30,
      environment: { TABLA, API_ID: http.apiId },
    });
    freno.addToRolePolicy(
      new PolicyStatement({
        actions: ["apigateway:PATCH"],
        resources: [`arn:${Aws.PARTITION}:apigateway:${this.region}::/apis/${http.apiId}`],
      }),
    );

    crearPresupuesto(this, config.correoAlertas, freno);
    crearAlarmas(this, config.correoAlertas, { muertos, worker, freno });

    new CfnOutput(this, "ApiUrl", { value: http.apiEndpoint });
    new CfnOutput(this, "ApiId", { value: http.apiId });
  }
}
