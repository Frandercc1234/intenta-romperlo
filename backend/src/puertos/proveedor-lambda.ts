import { InvokeCommand, LambdaClient, type LambdaClientConfig } from "@aws-sdk/client-lambda";
import { ESTADOS_COBRO } from "@intenta-romperlo/compartido";
import { z } from "zod";
import type { Respuesta } from "../proveedor/proveedor.ts";
import {
  ESPERA_COBRO_MS,
  ESPERA_REEMBOLSO_MS,
  ProveedorOcupado,
  TiempoAgotado,
  type ProveedorPagos,
} from "./proveedor-pagos.ts";

const respuesta = z.object({ estado: z.enum(ESTADOS_COBRO), repetido: z.boolean() });

/** Sin reintentos ocultos del SDK: dañarían la cuenta de intentos. */
export function clienteLambda(config: LambdaClientConfig = {}): LambdaClient {
  return new LambdaClient({ ...config, maxAttempts: 1 });
}

export function proveedorLambda(
  arn: string,
  cliente = clienteLambda(),
  { cobroMs = ESPERA_COBRO_MS, reembolsoMs = ESPERA_REEMBOLSO_MS } = {},
): ProveedorPagos {
  async function invocar(entrada: object, ms: number): Promise<Respuesta> {
    const abortar = AbortSignal.timeout(ms);
    let salida;
    try {
      salida = await cliente.send(
        new InvokeCommand({ FunctionName: arn, Payload: JSON.stringify(entrada) }),
        { abortSignal: abortar },
      );
    } catch (error) {
      if (abortar.aborted) throw new TiempoAgotado();
      if (error instanceof Error && error.name === "TooManyRequestsException") {
        throw new ProveedorOcupado();
      }
      throw error;
    }

    const cuerpo: unknown = JSON.parse(Buffer.from(salida.Payload ?? []).toString() || "null");
    if (salida.FunctionError) {
      const tipo = (cuerpo as { errorType?: string } | null)?.errorType;
      if (tipo === "ConflictoPersistente") throw new ProveedorOcupado();
      throw new Error(`El proveedor falló: ${tipo ?? salida.FunctionError}`);
    }
    return respuesta.parse(cuerpo);
  }

  return {
    cobrar: (clave, monto, simularCaida) =>
      invocar({ operacion: "cobrar", clave, monto, simularCaida }, cobroMs),
    reembolsar: (clave) => invocar({ operacion: "reembolsar", clave }, reembolsoMs),
  };
}
