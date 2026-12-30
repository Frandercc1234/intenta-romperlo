import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import type { Cola } from "./cola.ts";

export function colaSqs(url: string, cliente = new SQSClient({})): Cola {
  return {
    async enviar(mensaje, esperaSegundos) {
      await cliente.send(
        new SendMessageCommand({
          QueueUrl: url,
          MessageBody: JSON.stringify(mensaje),
          DelaySeconds: esperaSegundos,
        }),
      );
    },
  };
}
