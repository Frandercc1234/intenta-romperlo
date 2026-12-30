import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export interface Datos {
  doc: DynamoDBDocumentClient;
  tabla: string;
}

/** Con `endpoint` habla con DynamoDB Local; sin él, con AWS y las credenciales del entorno. */
export function crearDatos(tabla: string, endpoint?: string): Datos {
  // Una variable definida pero vacía no puede terminar creando recursos en AWS.
  if (endpoint === "") throw new Error("endpoint vacío: quita la variable o dale una URL");
  const local = endpoint
    ? {
        endpoint,
        region: "us-east-1",
        // DynamoDB Local exige credenciales pero no las revisa. No son de AWS.
        credentials: { accessKeyId: "local", secretAccessKey: "local" },
      }
    : {};
  return { doc: DynamoDBDocumentClient.from(new DynamoDBClient(local)), tabla };
}
