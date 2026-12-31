import {
  CreateTableCommand,
  DeleteTableCommand,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
} from "@aws-sdk/client-dynamodb";
import type { Datos } from "./cliente.ts";

const capacidad = (ReadCapacityUnits: number, WriteCapacityUnits: number) => ({
  ReadCapacityUnits,
  WriteCapacityUnits,
});

/** Para local y pruebas. En AWS la tabla la crea CDK, no esta función. */
export async function crearTabla({ doc, tabla }: Datos): Promise<void> {
  await doc.send(
    new CreateTableCommand({
      TableName: tabla,
      AttributeDefinitions: ["PK", "SK", "activa", "creadaEn"].map((AttributeName) => ({
        AttributeName,
        AttributeType: "S",
      })),
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      ProvisionedThroughput: capacidad(15, 20),
      GlobalSecondaryIndexes: [
        {
          IndexName: "GSI1",
          KeySchema: [
            { AttributeName: "activa", KeyType: "HASH" },
            { AttributeName: "creadaEn", KeyType: "RANGE" },
          ],
          Projection: { ProjectionType: "KEYS_ONLY" },
          ProvisionedThroughput: capacidad(5, 5),
        },
      ],
    }),
  );
  await waitUntilTableExists({ client: doc, maxWaitTime: 20, minDelay: 1 }, { TableName: tabla });
  await doc.send(
    new UpdateTimeToLiveCommand({
      TableName: tabla,
      TimeToLiveSpecification: { AttributeName: "expira", Enabled: true },
    }),
  );
}

export async function borrarTabla({ doc, tabla }: Datos): Promise<void> {
  await doc.send(new DeleteTableCommand({ TableName: tabla }));
}
