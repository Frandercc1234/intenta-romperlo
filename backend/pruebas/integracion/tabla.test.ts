import { DescribeTableCommand, DescribeTimeToLiveCommand } from "@aws-sdk/client-dynamodb";
import { describe, expect, it } from "vitest";
import { tablaDePrueba } from "./ayudas.ts";

const datos = tablaDePrueba();

describe("crearTabla", () => {
  it("crea la tabla aprovisionada con su índice de reservas activas", async () => {
    const { Table } = await datos.doc.send(new DescribeTableCommand({ TableName: datos.tabla }));

    expect(Table?.ProvisionedThroughput).toMatchObject({
      ReadCapacityUnits: 15,
      WriteCapacityUnits: 20,
    });
    expect(Table?.GlobalSecondaryIndexes).toMatchObject([
      {
        IndexName: "GSI1",
        KeySchema: [
          { AttributeName: "activa", KeyType: "HASH" },
          { AttributeName: "creadaEn", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "KEYS_ONLY" },
        ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
      },
    ]);
  });

  it("activa el TTL en el atributo expira", async () => {
    const respuesta = await datos.doc.send(
      new DescribeTimeToLiveCommand({ TableName: datos.tabla }),
    );

    expect(respuesta.TimeToLiveDescription).toMatchObject({
      AttributeName: "expira",
      TimeToLiveStatus: "ENABLED",
    });
  });
});
