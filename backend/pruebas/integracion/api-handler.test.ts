import { afterEach, describe, expect, it, vi } from "vitest";
import { tablaDePrueba } from "./ayudas.ts";

const datos = tablaDePrueba();

/** Lo mínimo de un evento HTTP API de API Gateway (formato 2.0). */
const evento = (ruta: string) => ({
  version: "2.0",
  routeKey: `GET ${ruta}`,
  rawPath: ruta,
  rawQueryString: "",
  headers: { host: "api.example.test" },
  requestContext: {
    domainName: "api.example.test",
    http: { method: "GET", path: ruta, sourceIp: "127.0.0.1" },
  },
  isBase64Encoded: false,
});

type Evento = Parameters<typeof import("../../src/api/handler.ts").handler>[0];

/** Cada vez una copia nueva del módulo, como un arranque en frío. */
async function atender(cambios: object = {}, entorno: Record<string, string> = {}) {
  vi.stubEnv("TABLA", datos.tabla);
  vi.stubEnv("COLA_URL", "http://localhost:1/cola");
  vi.stubEnv("DYNAMODB_ENDPOINT", process.env.DYNAMODB_ENDPOINT || "http://localhost:8000");
  for (const [nombre, valor] of Object.entries(entorno)) vi.stubEnv(nombre, valor);
  vi.resetModules();
  const { handler } = await import("../../src/api/handler.ts");
  return handler({ ...evento("/contador"), ...cambios } as unknown as Evento);
}

describe("handler de la Lambda api", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["un evento de API Gateway", {}],
    ["un GET que trae cuerpo", { body: "x" }],
  ])("responde %s", async (_caso, cambios) => {
    const respuesta = await atender(cambios);

    expect(respuesta.statusCode).toBe(200);
    expect(JSON.parse(respuesta.body)).toMatchObject({ reservas: 0 });
    expect(respuesta.headers?.["cache-control"]).toBe("no-store");
  });

  it("mal configurada responde 503 con el formato de la API", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const respuesta = await atender({}, { TABLA: "" });

    expect(respuesta.statusCode).toBe(503);
    expect(JSON.parse(respuesta.body)).toEqual({ error: { codigo: "NO_DISPONIBLE" } });
    expect(respuesta.headers?.["cache-control"]).toBe("no-store");
  });
});
