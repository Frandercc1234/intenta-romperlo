import { describe, expect, it } from "vitest";
import { crearDatos } from "../src/datos/cliente.ts";
import { crearLocal } from "../src/local/servidor.ts";

const origen = "http://localhost:5173";
const local = () => crearLocal(crearDatos("x", "http://localhost:1"), origen);

describe("servidor local: CORS como el de API Gateway", () => {
  it("responde la consulta previa del navegador", async () => {
    const respuesta = await local().app.request("/reservas", {
      method: "OPTIONS",
      headers: { Origin: origen, "Access-Control-Request-Method": "POST" },
    });

    expect(respuesta.status).toBe(204);
    expect(respuesta.headers.get("access-control-allow-origin")).toBe(origen);
    expect(respuesta.headers.get("access-control-allow-methods")).toBe("GET,POST,OPTIONS");
    expect(respuesta.headers.get("access-control-allow-headers")).toBe(
      "content-type,idempotency-key",
    );
  });

  it("no autoriza otro origen", async () => {
    const respuesta = await local().app.request("/reservas", {
      method: "OPTIONS",
      headers: { Origin: "http://otro.test", "Access-Control-Request-Method": "POST" },
    });

    expect(respuesta.headers.get("access-control-allow-origin")).toBeNull();
  });
});
