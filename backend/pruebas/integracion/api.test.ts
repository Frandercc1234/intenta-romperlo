import { randomUUID } from "node:crypto";
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { crearApp } from "../../src/api/app.ts";
import { listarEventos } from "../../src/datos/eventos.ts";
import { leerReserva } from "../../src/datos/reservas.ts";
import { procesar } from "../../src/worker/procesar.ts";
import { tablaDePrueba } from "./ayudas.ts";
import { correr, crearMundo, mensaje, type Mundo } from "./mundo.ts";

const datos = tablaDePrueba();

function montar(reloj?: () => Date) {
  const mundo = crearMundo(datos);
  if (reloj) mundo.ahora = reloj;
  const app = crearApp(mundo);
  return { mundo, app };
}
type App = ReturnType<typeof crearApp>;

async function pedir(app: App, metodo: string, ruta: string, extra: RequestInit = {}) {
  const respuesta = await app.request(ruta, { method: metodo, ...extra });
  const cuerpo = await respuesta.text();
  return {
    estado: respuesta.status,
    cuerpo: JSON.parse(cuerpo),
    texto: cuerpo,
    cabeceras: respuesta.headers,
  };
}

const error = (codigo: string) => ({ error: { codigo } });

async function sesionNueva(app: App): Promise<string> {
  return (await pedir(app, "POST", "/sesiones")).cuerpo.sesionId;
}

function reservar(app: App, cuerpo: unknown, clave: string | null = randomUUID()) {
  return pedir(app, "POST", "/reservas", {
    headers: clave === null ? {} : { "Idempotency-Key": clave },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
}

async function reservaNueva(app: App, extra: object = {}) {
  const sesionId = await sesionNueva(app);
  const { cuerpo } = await reservar(app, { sesionId, sabotajes: [], ...extra });
  return { sesionId, reservaId: cuerpo.reservaId as string };
}

const encender = (app: App, id: string) => pedir(app, "POST", `/reservas/${id}/avisos/encender`);

/** Una cola que falla mientras `rota` sea verdadero. */
function colaQueFalla(mundo: Mundo) {
  const interruptor = { rota: true };
  const enviar = mundo.cola.enviar.bind(mundo.cola);
  mundo.cola.enviar = async (...args) => {
    if (interruptor.rota) throw new Error("sqs caído: secreto");
    return enviar(...args);
  };
  return interruptor;
}

describe("GET /contador", () => {
  it("sin contador guardado devuelve ceros", async () => {
    const { estado, cuerpo } = await pedir(montar().app, "GET", "/contador");

    expect(estado).toBe(200);
    expect(cuerpo).toEqual({ reservas: 0, ataques: 0, cobrosDobles: 0, reservasPerdidas: 0 });
  });
});

describe("sesiones", () => {
  it("crea una sesión con 10 cupos y la lee", async () => {
    const { app } = montar();

    const creada = await pedir(app, "POST", "/sesiones");
    const leida = await pedir(app, "GET", `/sesiones/${creada.cuerpo.sesionId}`);

    expect(creada.estado).toBe(201);
    expect(creada.cuerpo).toEqual({ sesionId: expect.any(String), cuposDisponibles: 10 });
    expect(leida.estado).toBe(200);
    expect(leida.cuerpo).toEqual({ ...creada.cuerpo, reservasCreadas: 0 });
  });

  it.each(["no-es-uuid", randomUUID()])("una sesión inexistente da 404 (%s)", async (id) => {
    const { estado, cuerpo } = await pedir(montar().app, "GET", `/sesiones/${id}`);

    expect([estado, cuerpo]).toEqual([404, error("SESION_NO_EXISTE")]);
  });
});

describe("POST /reservas", () => {
  it("crea la reserva y manda el paso cupo", async () => {
    const { app, mundo } = montar();
    const sesionId = await sesionNueva(app);

    const { estado, cuerpo } = await reservar(app, { sesionId, sabotajes: [] });

    expect(estado).toBe(202);
    expect(cuerpo).toEqual({ reservaId: expect.any(String), repetida: false });
    expect(mundo.cola.pendientes).toEqual([
      { mensaje: mensaje(cuerpo.reservaId, "cupo"), esperaSegundos: 0 },
    ]);
    expect(await leerReserva(datos, cuerpo.reservaId)).toMatchObject({
      defensas: true,
      prueba: false,
    });
  });

  it("repetir la clave da 200, anota PETICION_REPETIDA y reenvía mientras está en proceso", async () => {
    const { app, mundo } = montar();
    const sesionId = await sesionNueva(app);
    const clave = randomUUID();
    const primera = await reservar(app, { sesionId, sabotajes: [] }, clave);

    const segunda = await reservar(app, { sesionId, sabotajes: [] }, clave);

    expect(segunda.estado).toBe(200);
    expect(segunda.cuerpo).toEqual({ reservaId: primera.cuerpo.reservaId, repetida: true });
    expect(mundo.cola.pendientes).toHaveLength(2);
    const codigos = (await listarEventos(datos, primera.cuerpo.reservaId)).map((e) => e.codigo);
    expect(codigos).toContain("PETICION_REPETIDA");

    await correr(mundo);
    await reservar(app, { sesionId, sabotajes: [] }, clave);
    expect(mundo.cola.pendientes).toEqual([]);
  });

  it("si falla el envío a la cola da 503, y repetir con la misma clave lo manda", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, mundo } = montar();
    const sesionId = await sesionNueva(app);
    const clave = randomUUID();
    const cola = colaQueFalla(mundo);

    const fallida = await reservar(app, { sesionId, sabotajes: [] }, clave);
    cola.rota = false;
    const repetida = await reservar(app, { sesionId, sabotajes: [] }, clave);

    expect([fallida.estado, fallida.cuerpo]).toEqual([503, error("NO_DISPONIBLE")]);
    expect(repetida.estado).toBe(200);
    expect(mundo.cola.pendientes.map((p) => p.mensaje)).toEqual([
      mensaje(repetida.cuerpo.reservaId, "cupo"),
    ]);
  });

  const valido = () => ({ sesionId: randomUUID(), sabotajes: [] });

  it.each([
    ["JSON roto", "{", randomUUID()],
    ["sin cabecera", valido(), null],
    ["cabecera que no es UUID", valido(), "abc"],
    ["un campo de más", { ...valido(), extra: 1 }, randomUUID()],
    ["un sabotaje desconocido", { ...valido(), sabotajes: ["OTRO"] }, randomUUID()],
    ["más de 2 KB", { ...valido(), relleno: "x".repeat(2100) }, randomUUID()],
    ["más de 2 KB que sería válido", JSON.stringify(valido()) + " ".repeat(2100), randomUUID()],
  ])("con %s da 400", async (_caso, cuerpo, clave) => {
    const respuesta = await reservar(montar().app, cuerpo, clave);

    expect([respuesta.estado, respuesta.cuerpo]).toEqual([400, error("ENTRADA_INVALIDA")]);
  });

  it.each(["no-es-uuid", randomUUID()])("con una sesión inexistente da 404 (%s)", async (id) => {
    const respuesta = await reservar(montar().app, { sesionId: id, sabotajes: [] });

    expect([respuesta.estado, respuesta.cuerpo]).toEqual([404, error("SESION_NO_EXISTE")]);
  });

  it("la reserva 21 de una sesión da 429 LIMITE_SESION", async () => {
    const { app } = montar();
    const sesionId = await sesionNueva(app);
    for (let i = 0; i < 20; i++) await reservar(app, { sesionId, sabotajes: [] });

    const respuesta = await reservar(app, { sesionId, sabotajes: [] });

    expect([respuesta.estado, respuesta.cuerpo]).toEqual([429, error("LIMITE_SESION")]);
  });

  it("con el tope del día alcanzado da 429 LIMITE_DIARIO", async () => {
    // Un día propio: no afecta a las demás pruebas.
    const { app } = montar(() => new Date("2027-03-01T12:00:00Z"));
    await datos.doc.send(
      new PutCommand({
        TableName: datos.tabla,
        Item: { PK: "LIMITE#2027-03-01", SK: "META", total: 500 },
      }),
    );
    const sesionId = await sesionNueva(app);

    const respuesta = await reservar(app, { sesionId, sabotajes: [] });

    expect([respuesta.estado, respuesta.cuerpo]).toEqual([429, error("LIMITE_DIARIO")]);
  });
});

describe("GET /reservas/:id", () => {
  it("el reporte es null hasta auditar", async () => {
    const { app, mundo } = montar();
    const { reservaId } = await reservaNueva(app);

    const antes = await pedir(app, "GET", `/reservas/${reservaId}`);
    await correr(mundo);
    const despues = await pedir(app, "GET", `/reservas/${reservaId}`);

    expect(antes.cuerpo).toMatchObject({ reserva: { reservaId }, cobros: [], reporte: null });
    expect(despues.estado).toBe(200);
    expect(despues.cuerpo.reporte).toMatchObject({
      estado: "CONFIRMADA",
      cobrosHechos: 1,
      cobrosReembolsados: 0,
      avisoEnviado: true,
    });
    expect(despues.cuerpo.cobros).toMatchObject([{ estado: "CAPTURADO", monto: 85 }]);
    expect(despues.cuerpo.eventos.map((e: { codigo: string }) => e.codigo)).toContain(
      "GUIA_CONFIRMADO",
    );
    expect(despues.cuerpo.reserva).not.toHaveProperty("PK");
  });

  it.each(["no-es-uuid", randomUUID()])("una reserva inexistente da 404 (%s)", async (id) => {
    const { app } = montar();

    for (const respuesta of [await pedir(app, "GET", `/reservas/${id}`), await encender(app, id)]) {
      expect([respuesta.estado, respuesta.cuerpo]).toEqual([404, error("RESERVA_NO_EXISTE")]);
    }
  });
});

describe("POST /reservas/:id/avisos/encender", () => {
  const encendidos = async (reservaId: string) =>
    (await listarEventos(datos, reservaId)).filter((e) => e.codigo === "AVISOS_ENCENDIDOS").length;

  async function enEspera(app: App, mundo: Mundo) {
    const { reservaId } = await reservaNueva(app, { sabotajes: ["AVISOS_APAGADOS"] });
    await correr(mundo);
    return reservaId;
  }

  it("enciende, manda el aviso y el reporte no vuelve a null", async () => {
    const { app, mundo } = montar();
    const reservaId = await enEspera(app, mundo);

    const respuesta = await encender(app, reservaId);
    const durante = await pedir(app, "GET", `/reservas/${reservaId}`);

    expect([respuesta.estado, respuesta.cuerpo]).toEqual([202, { ok: true }]);
    expect(mundo.cola.pendientes).toEqual([
      { mensaje: mensaje(reservaId, "aviso"), esperaSegundos: 0 },
    ]);
    expect(durante.cuerpo.reporte).toMatchObject({ avisoEnviado: false });
    await correr(mundo);
    const despues = await pedir(app, "GET", `/reservas/${reservaId}`);
    expect(despues.cuerpo.reporte).toMatchObject({ avisoEnviado: true });
    expect(await encendidos(reservaId)).toBe(1);

    const otra = await encender(app, reservaId);
    expect([otra.estado, otra.cuerpo]).toEqual([409, error("AVISO_NO_PENDIENTE")]);
  });

  it("si falla el envío da 503 y se puede repetir, sin duplicar el evento", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { app, mundo } = montar();
    const reservaId = await enEspera(app, mundo);
    const cola = colaQueFalla(mundo);

    const fallida = await encender(app, reservaId);
    cola.rota = false;
    const repetida = await encender(app, reservaId);

    expect(fallida.estado).toBe(503);
    expect(repetida.estado).toBe(202);
    expect(mundo.cola.pendientes).toHaveLength(1);
    expect(await encendidos(reservaId)).toBe(1);
  });

  it("dos a la vez: las dos dan 202 y hay un solo evento", async () => {
    const { app, mundo } = montar();
    const reservaId = await enEspera(app, mundo);

    const respuestas = await Promise.all([encender(app, reservaId), encender(app, reservaId)]);

    expect(respuestas.map((r) => r.estado)).toEqual([202, 202]);
    expect(await encendidos(reservaId)).toBe(1);
  });

  it("con la reserva en proceso da 409", async () => {
    const { app } = montar();
    const { reservaId } = await reservaNueva(app, { sabotajes: ["AVISOS_APAGADOS"] });

    expect((await encender(app, reservaId)).estado).toBe(409);
  });

  it("sin defensas da 409, antes y después de perder el aviso", async () => {
    const { app, mundo } = montar();
    const { reservaId } = await reservaNueva(app, {
      sabotajes: ["AVISOS_APAGADOS"],
      defensas: false,
    });
    // Hasta que la guía está confirmada y el aviso sigue pendiente.
    while (mundo.cola.pendientes[0]!.mensaje.paso !== "aviso") {
      await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    }
    const ventana = await encender(app, reservaId);
    await correr(mundo);
    const perdido = await encender(app, reservaId);

    expect([ventana.estado, ventana.cuerpo]).toEqual([409, error("AVISO_NO_PENDIENTE")]);
    expect(perdido.estado).toBe(409);
    expect(await encendidos(reservaId)).toBe(0);
  });
});

describe("todas las respuestas", () => {
  const roto = () => {
    const doc = Object.create(datos.doc) as typeof datos.doc;
    doc.send = (async () => {
      throw new Error("secreto interno de la tabla");
    }) as typeof datos.doc.send;
    const mundo = crearMundo({ ...datos, doc });
    return crearApp(mundo);
  };

  it.each([
    ["POST", "/sesiones"],
    ["GET", `/sesiones/${randomUUID()}`],
    ["POST", "/reservas"],
    ["GET", `/reservas/${randomUUID()}`],
    ["POST", `/reservas/${randomUUID()}/avisos/encender`],
    ["GET", "/contador"],
  ])("%s %s con los datos caídos da 503 sin detalles", async (metodo, ruta) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const extra =
      ruta === "/reservas"
        ? {
            headers: { "Idempotency-Key": randomUUID() },
            body: JSON.stringify({ sesionId: randomUUID(), sabotajes: [] }),
          }
        : {};

    const respuesta = await pedir(roto(), metodo, ruta, extra);

    expect(respuesta.estado).toBe(503);
    expect(respuesta.texto).toBe(JSON.stringify(error("NO_DISPONIBLE")));
    expect(respuesta.cabeceras.get("cache-control")).toBe("no-store");
  });

  it("llevan no-store y ninguna cabecera de CORS", async () => {
    const { app } = montar();
    const origen = { headers: { Origin: "http://localhost:5173" } };

    for (const respuesta of [
      await pedir(app, "POST", "/sesiones", origen),
      await pedir(app, "GET", "/sesiones/x", origen),
      await reservar(app, "{"),
    ]) {
      expect(respuesta.cabeceras.get("cache-control")).toBe("no-store");
      expect(respuesta.cabeceras.get("access-control-allow-origin")).toBeNull();
    }
  });
});
