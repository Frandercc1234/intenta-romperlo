import { UpdateApiCommand, type ApiGatewayV2Client } from "@aws-sdk/client-apigatewayv2";
import { describe, expect, it, vi } from "vitest";
import { frenar } from "../src/freno/api.ts";
import { handler } from "../src/freno/handler.ts";
import { quitar } from "../src/freno/quitar.ts";

function falso() {
  const enviados: unknown[] = [];
  const send = vi.fn(async (comando: UpdateApiCommand) => (enviados.push(comando.input), {}));
  return { cliente: { send } as unknown as ApiGatewayV2Client, enviados };
}

describe("freno", () => {
  it("apaga la dirección pública de la API", async () => {
    const { cliente, enviados } = falso();

    await frenar(cliente, "abc123", true);

    expect(enviados).toEqual([{ ApiId: "abc123", DisableExecuteApiEndpoint: true }]);
  });

  it("sin API_ID la Lambda falla en vez de dar el freno por puesto", async () => {
    vi.stubEnv("API_ID", "");

    await expect(handler()).rejects.toThrow("API_ID");
    vi.unstubAllEnvs();
  });
});

describe("freno:quitar", () => {
  it("avisa que hay que revisar el gasto y enciende la API si se confirma", async () => {
    const { cliente, enviados } = falso();
    const dicho: string[] = [];

    const quitado = await quitar({
      cliente,
      apiId: "abc123",
      decir: (texto) => dicho.push(texto),
      preguntar: async () => " SI ",
    });

    expect(quitado).toBe(true);
    expect(dicho.join("\n")).toMatch(/gasto/);
    expect(enviados).toEqual([{ ApiId: "abc123", DisableExecuteApiEndpoint: false }]);
  });

  it.each(["", "no", "s", "yes"])("no hace nada si la respuesta es «%s»", async (respuesta) => {
    const { cliente, enviados } = falso();

    const quitado = await quitar({
      cliente,
      apiId: "abc123",
      decir: () => {},
      preguntar: async () => respuesta,
    });

    expect(quitado).toBe(false);
    expect(enviados).toEqual([]);
  });
});
