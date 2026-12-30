import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import type { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { afterEach, describe, expect, it } from "vitest";
import { ConflictoPersistente } from "../src/datos/transaccion.ts";
import type { Proveedor } from "../src/proveedor/proveedor.ts";
import { ColaEnMemoria } from "../src/puertos/cola-memoria.ts";
import { colaSqs } from "../src/puertos/cola-sqs.ts";
import { clienteLambda, proveedorLambda } from "../src/puertos/proveedor-lambda.ts";
import { proveedorEnMemoria } from "../src/puertos/proveedor-memoria.ts";
import { ProveedorOcupado, TiempoAgotado } from "../src/puertos/proveedor-pagos.ts";

const mensaje = { reservaId: "r", paso: "cobro" as const, intento: 2 };
const capturado = { estado: "CAPTURADO" as const, repetido: false };
const clave = "r:cobro";

describe("cola", () => {
  it("en memoria guarda el mensaje con su espera", async () => {
    const cola = new ColaEnMemoria();

    await cola.enviar(mensaje, 4);

    expect(cola.pendientes).toEqual([{ mensaje, esperaSegundos: 4 }]);
  });

  it("SQS manda el mensaje como JSON con DelaySeconds", async () => {
    const enviados: unknown[] = [];
    const cliente = { send: async (c: SendMessageCommand) => enviados.push(c.input) };

    await colaSqs("https://cola", cliente as unknown as SQSClient).enviar(mensaje, 4);

    expect(enviados).toEqual([
      { QueueUrl: "https://cola", MessageBody: JSON.stringify(mensaje), DelaySeconds: 4 },
    ]);
  });
});

describe("proveedor en memoria", () => {
  const conCobrar = (cobrar: Proveedor["cobrar"]): Proveedor => ({
    cobrar,
    reembolsar: async () => ({ estado: "REEMBOLSADO", repetido: false }),
  });

  it("devuelve la respuesta del proveedor", async () => {
    const puerto = proveedorEnMemoria(conCobrar(async () => capturado));

    expect(await puerto.cobrar(clave, 85, false)).toEqual(capturado);
  });

  it("da TiempoAgotado si no contesta a tiempo", async () => {
    const mudo = conCobrar(() => new Promise(() => {}));
    const puerto = proveedorEnMemoria(mudo, { cobroMs: 10 });

    await expect(puerto.cobrar(clave, 85, true)).rejects.toThrow(TiempoAgotado);
  });

  it("un ConflictoPersistente es proveedor ocupado", async () => {
    const puerto = proveedorEnMemoria(
      conCobrar(async () => {
        throw new ConflictoPersistente();
      }),
    );

    await expect(puerto.cobrar(clave, 85, false)).rejects.toThrow(ProveedorOcupado);
  });

  it("deja pasar un error inesperado", async () => {
    const puerto = proveedorEnMemoria(
      conCobrar(async () => {
        throw new TypeError("roto");
      }),
    );

    await expect(puerto.cobrar(clave, 85, false)).rejects.toThrow(TypeError);
  });
});

/** Un cliente de Lambda simulado que responde lo que se le diga. */
function simulado(responder: () => object) {
  const invocaciones: unknown[] = [];
  const cliente = {
    send: async (comando: InvokeCommand) => {
      const { FunctionName, Payload } = comando.input;
      invocaciones.push({ FunctionName, entrada: JSON.parse(String(Payload)) });
      return responder();
    },
  };
  return { puerto: proveedorLambda("arn", cliente as unknown as LambdaClient), invocaciones };
}

const carga = (cuerpo: unknown) => Buffer.from(JSON.stringify(cuerpo));
const fallo = (errorType: string) => () => ({
  FunctionError: "Unhandled",
  Payload: carga({ errorType, errorMessage: "x" }),
});

describe("proveedor Lambda", () => {
  it("invoca con la entrada del handler y devuelve su respuesta", async () => {
    const { puerto, invocaciones } = simulado(() => ({ Payload: carga(capturado) }));

    expect(await puerto.cobrar(clave, 85, true)).toEqual(capturado);
    await puerto.reembolsar(clave);

    expect(invocaciones).toEqual([
      {
        FunctionName: "arn",
        entrada: { operacion: "cobrar", clave, monto: 85, simularCaida: true },
      },
      { FunctionName: "arn", entrada: { operacion: "reembolsar", clave } },
    ]);
  });

  it.each([
    [
      "Lambda rechaza por concurrencia",
      () => {
        throw Object.assign(new Error("x"), { name: "TooManyRequestsException" });
      },
    ],
    ["la función lanza ConflictoPersistente", fallo("ConflictoPersistente")],
  ])("es ocupado cuando %s", async (_caso, responder) => {
    const { puerto } = simulado(responder);

    await expect(puerto.reembolsar(clave)).rejects.toThrow(ProveedorOcupado);
  });

  it.each([
    ["la función lanza otro error", fallo("TypeError")],
    ["la respuesta no tiene la forma esperada", () => ({ Payload: carga({ estado: "OTRO" }) })],
    ["no hay respuesta", () => ({})],
  ])("es un error inesperado cuando %s", async (_caso, responder) => {
    const { puerto } = simulado(responder);

    const error = await puerto.cobrar(clave, 85, false).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ProveedorOcupado);
    expect(error).not.toBeInstanceOf(TiempoAgotado);
  });
});

describe("cliente de Lambda real contra un servidor falso", () => {
  let cerrar = () => {};
  afterEach(() => cerrar());

  async function servidor(responder: (res: ServerResponse) => void) {
    let peticiones = 0;
    const http = createServer((_req, res) => {
      peticiones++;
      responder(res);
    });
    await new Promise<void>((listo) => http.listen(0, "127.0.0.1", listo));
    cerrar = () => {
      http.closeAllConnections();
      http.close();
    };
    const cliente = clienteLambda({
      endpoint: `http://127.0.0.1:${(http.address() as AddressInfo).port}`,
      region: "us-east-1",
      credentials: { accessKeyId: "local", secretAccessKey: "local" },
    });
    return { cliente, peticiones: () => peticiones };
  }

  it("llama una sola vez aunque el error sea de los que el SDK reintenta", async () => {
    const { cliente, peticiones } = await servidor((res) => {
      res.writeHead(429, { "x-amzn-errortype": "TooManyRequestsException" }).end("{}");
    });

    await expect(proveedorLambda("arn", cliente).cobrar(clave, 85, false)).rejects.toThrow(
      ProveedorOcupado,
    );
    expect(peticiones()).toBe(1);
  });

  it("da TiempoAgotado si no contesta a tiempo", async () => {
    const { cliente, peticiones } = await servidor(() => {});

    const promesa = proveedorLambda("arn", cliente, { cobroMs: 100 }).cobrar(clave, 85, false);

    await expect(promesa).rejects.toThrow(TiempoAgotado);
    expect(peticiones()).toBe(1);
  });
});
