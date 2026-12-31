import { Duration, RemovalPolicy } from "aws-cdk-lib";
import { AttributeType, BillingMode, ProjectionType, Table } from "aws-cdk-lib/aws-dynamodb";
import { PolicyStatement, type IGrantable } from "aws-cdk-lib/aws-iam";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

const texto = (name: string) => ({ name, type: AttributeType.STRING });

export function crearTabla(ambito: Construct): Table {
  const tabla = new Table(ambito, "Tabla", {
    tableName: "intenta-romperlo",
    partitionKey: texto("PK"),
    sortKey: texto("SK"),
    billingMode: BillingMode.PROVISIONED,
    readCapacity: 15,
    writeCapacity: 20,
    timeToLiveAttribute: "expira",
    // Se va con el stack: ver la decisión en infra/README.md.
    removalPolicy: RemovalPolicy.DESTROY,
  });
  tabla.addGlobalSecondaryIndex({
    indexName: "GSI1",
    partitionKey: texto("activa"),
    sortKey: texto("creadaEn"),
    projectionType: ProjectionType.KEYS_ONLY,
    readCapacity: 5,
    writeCapacity: 5,
  });
  return tabla;
}

/**
 * Leer y escribir la tabla, con las acciones que usa el backend y sin comodines.
 * `grantReadWriteData` daría además Scan, borrados y `index/*`.
 */
export function permitirTabla(tabla: Table, a: IGrantable): void {
  a.grantPrincipal.addToPrincipalPolicy(
    new PolicyStatement({
      actions: ["GetItem", "Query", "PutItem", "UpdateItem"].map((accion) => `dynamodb:${accion}`),
      resources: [tabla.tableArn],
    }),
  );
}

export function permitirIndice(tabla: Table, a: IGrantable): void {
  a.grantPrincipal.addToPrincipalPolicy(
    new PolicyStatement({
      actions: ["dynamodb:Query"],
      resources: [`${tabla.tableArn}/index/GSI1`],
    }),
  );
}

export function crearColas(ambito: Construct): { trabajo: Queue; muertos: Queue } {
  const muertos = new Queue(ambito, "Muertos", {
    queueName: "trabajo-dlq",
    retentionPeriod: Duration.days(14),
    enforceSSL: true,
  });
  const trabajo = new Queue(ambito, "Trabajo", {
    queueName: "trabajo",
    visibilityTimeout: Duration.seconds(90),
    deadLetterQueue: { queue: muertos, maxReceiveCount: 5 },
    enforceSSL: true,
  });
  return { trabajo, muertos };
}
