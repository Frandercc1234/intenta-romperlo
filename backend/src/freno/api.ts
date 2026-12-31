import { UpdateApiCommand, type ApiGatewayV2Client } from "@aws-sdk/client-apigatewayv2";

/** Con el freno puesto, la dirección pública de la API deja de responder. */
export async function frenar(
  cliente: ApiGatewayV2Client,
  apiId: string,
  puesto: boolean,
): Promise<void> {
  await cliente.send(new UpdateApiCommand({ ApiId: apiId, DisableExecuteApiEndpoint: puesto }));
}
