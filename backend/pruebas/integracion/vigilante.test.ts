import { randomUUID } from "node:crypto";
import type { MensajeCola, Sabotaje } from "@intenta-romperlo/compartido";
import { DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Datos } from "../../src/datos/cliente.ts";
import { crearReserva, leerReserva } from "../../src/datos/reservas.ts";
import { crearSesion } from "../../src/datos/sesiones.ts";
import { TiempoAgotado } from "../../src/puertos/proveedor-pagos.ts";
import { rescatar } from "../../src/vigilante/rescatar.ts";
import { auditar } from "../../src/worker/auditar.ts";
import { procesar } from "../../src/worker/procesar.ts";
import { contenido, interceptando, tablaDePrueba } from "./ayudas.ts";
import {
  Corte,
  correr,
  conProveedor,
  crearMundo,
  foto,
  mensaje,
  midiendoContador,
  type Mundo,
} from "./mundo.ts";

const datos = tablaDePrueba();

const MINUTO = 60_000;
const CINCO_MINUTOS = 5 * MINUTO;
const SEIS_HORAS = 6 * 60 * MINUTO;

// El vigilante recorre toda la tabla: cada prueba empieza sin nada de las anteriores.
beforeEach(async () => {
  for (const { PK, SK } of await contenido(datos)) {
    await datos.doc.send(new DeleteCommand({ TableName: datos.tabla, Key: { PK, SK } }));
  }
});
afterEach(() => vi.restoreAllMocks());

interface Pedido {
  sabotajes?: Sabotaje[];
  defensas?: boolean;
  prueba?: boolean;
}

/** Una reserva creada cuyo primer mensaje se perdió. */
async function reservaSinMensaje(pedido: Pedido = {}) {
  const { sabotajes = [], defensas = true, prueba = false } = pedido;
  const { sesionId } = await crearSesion(datos);
  const nueva = { sesionId, clave: randomUUID(), sabotajes, defensas, prueba };
  const creada = await crearReserva(datos, nueva);
  if (!creada.ok) throw new Error(creada.error);
  return creada.reserva.reservaId;
}

/** Procesa mensajes hasta que `parar` se cumple y pierde los que quedan en la cola. */
async function avanzarHasta(
  mundo: Mundo,
  reservaId: string,
  parar: (siguiente: MensajeCola) => boolean | Promise<boolean>,
) {
  await mundo.cola.enviar(mensaje(reservaId, "cupo"), 0);
  while (!(await parar(mundo.cola.pendientes[0]!.mensaje))) {
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
  }
  mundo.cola.pendientes.length = 0;
}

const antesDe = (paso: MensajeCola["paso"]) => (siguiente: MensajeCola) => siguiente.paso === paso;

/** Corre el vigilante como si la reserva tuviera `edad` milisegundos. */
async function vigilar(mundo: Mundo, reservaId: string, edad: number, conDatos: Datos = datos) {
  const { creadaEn } = (await leerReserva(datos, reservaId))!;
  const ahora = () => new Date(Date.parse(creadaEn) + edad);
  await rescatar({ datos: conDatos, cola: mundo.cola, ahora });
}

const enviados = (mundo: Mundo) => mundo.cola.pendientes.map((p) => p.mensaje);

const confirmada = {
  estado: "CONFIRMADA",
  auditada: true,
  activa: false,
  cobros: ["CAPTURADO"],
  movimientos: ["CARGO"],
  cupos: 9,
};
const cancelada = {
  estado: "CANCELADA",
  auditada: true,
  activa: false,
  cobros: ["REEMBOLSADO"],
  movimientos: ["CARGO", "DEVOLUCION"],
  cupos: 10,
};
const suma = (reservas: number, ataques = 0, reservasPerdidas = 0) => ({
  reservas,
  ataques,
  cobrosDobles: 0,
  reservasPerdidas,
});

/** Un mundo que se corta justo antes de la transacción que audita. */
const sinPoderAuditar = () =>
  crearMundo(
    interceptando(datos, (comando) => {
      const audita = comando.input.TransactItems?.some((e) =>
        e.Update?.ConditionExpression?.includes("attribute_not_exists(#auditada)"),
      );
      if (audita) throw new Corte();
    }),
  );

describe("una reserva atascada termina bien", () => {
  it.each(["cupo", "cobro", "guia", "aviso"] as const)("antes de %s", async (paso) => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje();
    await avanzarHasta(mundo, reservaId, antesDe(paso));

    await vigilar(mundo, reservaId, 6 * MINUTO);

    expect(enviados(mundo)).toEqual([mensaje(reservaId, paso)]);
    await correr(mundo);
    expect(await foto(mundo, reservaId)).toMatchObject(confirmada);
    expect(await sumado()).toEqual(suma(1));
  });

  it("en COMPENSANDO", async () => {
    const mundo = crearMundo(datos);
    // El reembolso no responde y el mensaje que lo reintentaría se pierde.
    const sinReembolso = conProveedor(mundo, {
      reembolsar: () => Promise.reject(new TiempoAgotado()),
    });
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje({ sabotajes: ["COBRO_CAE"] });
    await avanzarHasta(sinReembolso, reservaId, async () => {
      return (await leerReserva(datos, reservaId))!.estado === "COMPENSANDO";
    });

    await vigilar(mundo, reservaId, 6 * MINUTO);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject(cancelada);
    expect(await sumado()).toEqual(suma(1, 1));
  });

  it("CANCELADA sin auditar", async () => {
    const roto = sinPoderAuditar();
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje({ sabotajes: ["COBRO_CAE"] });
    await expect(avanzarHasta(roto, reservaId, () => false)).rejects.toThrow(Corte);
    expect(await leerReserva(datos, reservaId)).toMatchObject({ estado: "CANCELADA" });
    expect((await leerReserva(datos, reservaId))!.auditada).toBeUndefined();

    await vigilar(mundo, reservaId, 6 * MINUTO);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject(cancelada);
    expect(await sumado()).toEqual(suma(1, 1));
  });

  it("CONFIRMADA con todos los pasos hechos, sin auditar", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje();
    const roto = sinPoderAuditar();
    await expect(avanzarHasta(roto, reservaId, () => false)).rejects.toThrow(Corte);
    expect((await foto(mundo, reservaId)).pasos).toMatchObject({ aviso: "HECHO" });

    await vigilar(mundo, reservaId, 6 * MINUTO);

    expect(enviados(mundo)).toEqual([mensaje(reservaId, "aviso")]);
    await correr(mundo);
    expect(await foto(mundo, reservaId)).toMatchObject(confirmada);
    expect(await sumado()).toEqual(suma(1));
  });

  it("con el aviso EN_ESPERA, sin auditar", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje({ sabotajes: ["AVISOS_APAGADOS"] });
    const roto = sinPoderAuditar();
    await expect(avanzarHasta(roto, reservaId, () => false)).rejects.toThrow(Corte);
    expect((await foto(mundo, reservaId)).pasos).toMatchObject({ aviso: "EN_ESPERA" });

    await vigilar(mundo, reservaId, 6 * MINUTO);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject(confirmada);
    expect(await sumado()).toEqual(suma(1, 1));
  });

  it("sin defensas: se retoma igual y no suma", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje({ defensas: false });
    await avanzarHasta(mundo, reservaId, antesDe("guia"));

    await vigilar(mundo, reservaId, 6 * MINUTO);

    expect(enviados(mundo)).toEqual([mensaje(reservaId, "guia")]);
    await correr(mundo);
    expect(await foto(mundo, reservaId)).toMatchObject({ estado: "CONFIRMADA", auditada: true });
    expect(await sumado()).toEqual(suma(0));
  });
});

describe("límites de edad", () => {
  it.each([MINUTO, CINCO_MINUTOS])("a los %i ms no la toca", async (edad) => {
    const mundo = crearMundo(datos);
    const reservaId = await reservaSinMensaje();
    const antes = await contenido(datos);

    await vigilar(mundo, reservaId, edad);

    expect(enviados(mundo)).toEqual([]);
    expect(await contenido(datos)).toEqual(antes);
  });

  it.each([CINCO_MINUTOS + 1, SEIS_HORAS - 1])(
    "a los %i ms envía el paso y no la modifica",
    async (edad) => {
      const mundo = crearMundo(datos);
      const reservaId = await reservaSinMensaje();
      const antes = await contenido(datos);

      await vigilar(mundo, reservaId, edad);

      expect(enviados(mundo)).toEqual([mensaje(reservaId, "cupo")]);
      expect(await contenido(datos)).toEqual(antes);
    },
  );

  it("justo a las 6 horas la cierra como perdida, sin cambiar su estado", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje({ sabotajes: ["COBRO_CAE"] });

    await vigilar(mundo, reservaId, SEIS_HORAS);

    const reserva = (await leerReserva(datos, reservaId))!;
    expect(reserva).toMatchObject({ estado: "EN_PROCESO", auditada: true });
    expect(reserva.activa).toBeUndefined();
    expect(enviados(mundo)).toEqual([]);
    expect(await sumado()).toEqual(suma(1, 0, 1));
  });

  it.each([
    ["de prueba", { prueba: true }],
    ["sin defensas", { defensas: false }],
  ])("a las 6 horas una %s no suma", async (_caso, pedido) => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje(pedido);

    await vigilar(mundo, reservaId, SEIS_HORAS);

    expect(await leerReserva(datos, reservaId)).toMatchObject({ auditada: true });
    expect(await sumado()).toEqual(suma(0));
  });
});

describe("suma una sola vez", () => {
  it("corriendo dos veces seguidas antes de las 6 horas", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje();

    await vigilar(mundo, reservaId, 6 * MINUTO);
    await vigilar(mundo, reservaId, 6 * MINUTO);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject(confirmada);
    expect(await sumado()).toEqual(suma(1));
  });

  it("corriendo dos veces seguidas, o a la vez, a las 6 horas", async () => {
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje();

    await Promise.all([
      vigilar(mundo, reservaId, SEIS_HORAS),
      vigilar(mundo, reservaId, SEIS_HORAS),
    ]);
    await vigilar(mundo, reservaId, SEIS_HORAS);

    expect(await sumado()).toEqual(suma(1, 0, 1));
  });

  it("si el worker audita justo antes de que el vigilante la cierre", async () => {
    const roto = sinPoderAuditar();
    const mundo = crearMundo(datos);
    const sumado = await midiendoContador(datos);
    const reservaId = await reservaSinMensaje();
    await expect(avanzarHasta(roto, reservaId, () => false)).rejects.toThrow(Corte);

    let adelantado = false;
    const conCarrera = interceptando(datos, async () => {
      if (adelantado) return;
      adelantado = true;
      await auditar(mundo, reservaId);
    });
    await vigilar(mundo, reservaId, SEIS_HORAS, conCarrera);

    expect(adelantado).toBe(true);
    expect(await sumado()).toEqual(suma(1));
  });
});

/** El índice devuelve de a `porPagina` y, si se piden, claves de más, como si viniera atrasado. */
function conIndice(porPagina: number, deMas: string[] = []) {
  const consultas = { paginas: 0 };
  const doc = Object.create(datos.doc) as Datos["doc"];
  doc.send = (async (comando: Parameters<Datos["doc"]["send"]>[0]) => {
    if (!(comando instanceof QueryCommand) || comando.input.IndexName !== "GSI1") {
      return datos.doc.send(comando);
    }
    const respuesta = await datos.doc.send(
      new QueryCommand({ ...comando.input, Limit: porPagina }),
    );
    const atrasadas = consultas.paginas++ === 0 ? deMas : [];
    const claves = atrasadas.map((id) => ({ PK: `RES#${id}`, SK: "META" }));
    return { ...respuesta, Items: [...claves, ...(respuesta.Items ?? [])] };
  }) as Datos["doc"]["send"];
  return { datos: { ...datos, doc }, consultas };
}

describe("el índice", () => {
  it("con más de una página de reservas activas, las atiende todas", async () => {
    const mundo = crearMundo(datos);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await reservaSinMensaje());
    const indice = conIndice(2);

    await vigilar(mundo, ids.at(-1)!, 6 * MINUTO, indice.datos);

    expect(indice.consultas.paginas).toBeGreaterThan(2);
    expect(
      enviados(mundo)
        .map((m) => m.reservaId)
        .sort(),
    ).toEqual([...ids].sort());
  });

  it("si viene atrasado, salta las auditadas y las que no existen", async () => {
    const mundo = crearMundo(datos);
    const auditada = await reservaSinMensaje();
    await vigilar(mundo, auditada, SEIS_HORAS);
    const reservaId = await reservaSinMensaje();
    const sumado = await midiendoContador(datos);
    const indice = conIndice(100, [auditada, randomUUID()]);

    await vigilar(mundo, reservaId, 6 * MINUTO, indice.datos);

    expect(enviados(mundo)).toEqual([mensaje(reservaId, "cupo")]);
    expect(await sumado()).toEqual(suma(0));
  });
});

describe("si una reserva falla", () => {
  it("sigue con las demás y al final lanza un error", async () => {
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const mundo = crearMundo(datos);
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await reservaSinMensaje());
    const enviar = mundo.cola.enviar.bind(mundo.cola);
    mundo.cola.enviar = async (m, espera) => {
      if (m.reservaId === ids[0]) throw new Error("sqs caído");
      return enviar(m, espera);
    };

    await expect(vigilar(mundo, ids.at(-1)!, 6 * MINUTO)).rejects.toThrow("1 de 3");

    expect(
      enviados(mundo)
        .map((m) => m.reservaId)
        .sort(),
    ).toEqual(ids.slice(1).sort());
    expect(registro).toHaveBeenCalledWith(expect.stringContaining(ids[0]!), expect.any(Error));
  });
});
