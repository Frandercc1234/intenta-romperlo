import { describe, expect, it, vi } from "vitest";
import { crearApi, ErrorApi } from "../src/api/cliente.ts";

const respuesta = (estado: number, cuerpo: unknown) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status: estado });

const con = (estado: number, cuerpo: unknown) => {
  const pedir = vi.fn<typeof fetch>(async () => respuesta(estado, cuerpo));
  return { pedir, api: crearApi("http://api.test", pedir) };
};

describe("cliente HTTP", () => {
  it("manda la reserva con la clave en la cabecera y el pedido en el cuerpo", async () => {
    const { api, pedir } = con(202, { reservaId: "r1", repetida: false });
    const pedido = { sesionId: "s1", sabotajes: [], defensas: true, prueba: false };

    await expect(api.reservar("clave-1", pedido)).resolves.toMatchObject({ reservaId: "r1" });

    const [url, opciones] = pedir.mock.calls[0]!;
    expect(url).toBe("http://api.test/reservas");
    expect(opciones).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "clave-1" },
      body: JSON.stringify(pedido),
    });
  });

  it("usa las rutas de la API", async () => {
    const { api, pedir } = con(200, {});

    await api.crearSesion();
    await api.leerSesion("s1");
    await api.verReserva("r1");
    await api.encenderAvisos("r1");
    await api.contador();

    expect(pedir.mock.calls.map(([url, o]) => `${o?.method} ${String(url)}`)).toEqual([
      "POST http://api.test/sesiones",
      "GET http://api.test/sesiones/s1",
      "GET http://api.test/reservas/r1",
      "POST http://api.test/reservas/r1/avisos/encender",
      "GET http://api.test/contador",
    ]);
  });

  it.each([
    [429, { error: { codigo: "LIMITE_SESION" } }, "LIMITE_SESION"],
    [429, "Too Many Requests", undefined],
    [503, { message: "Service Unavailable" }, undefined],
  ])("un %i da un error con su estado y código", async (estado, cuerpo, codigo) => {
    const { api } = con(estado, cuerpo);

    const error = await api.contador().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ estado, codigo });
  });

  it("sin respuesta, el error no tiene estado", async () => {
    const api = crearApi("http://api.test", async () => {
      throw new TypeError("Failed to fetch");
    });

    const error = await api.contador().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect(error).toMatchObject({ estado: undefined, codigo: undefined });
  });
});

describe("sondeo de la API", () => {
  it("es alcanzable si el servidor contesta, aunque el navegador no deje leer la respuesta", async () => {
    const pedir = vi.fn<typeof fetch>(async () => new Response(null));
    await expect(crearApi("http://api", pedir).alcanzable()).resolves.toBe(true);
    expect(pedir.mock.calls[0]![1]).toMatchObject({ mode: "no-cors", cache: "no-store" });
  });

  it("sin red no es alcanzable", async () => {
    const pedir = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(crearApi("http://api", pedir).alcanzable()).resolves.toBe(false);
  });
});

it("marca las peticiones que agotan el plazo", async () => {
  const pedir = vi.fn<typeof fetch>(async () => {
    throw new DOMException("plazo", "TimeoutError");
  });
  await expect(crearApi("http://api", pedir).contador()).rejects.toMatchObject({ agotada: true });
});
