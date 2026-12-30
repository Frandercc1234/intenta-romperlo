import { randomUUID } from "node:crypto";
import { DeleteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it } from "vitest";
import { listarEventos } from "../../src/datos/eventos.ts";
import { ConflictoPersistente } from "../../src/datos/transaccion.ts";
import { leerReserva } from "../../src/datos/reservas.ts";
import { ProveedorOcupado, TiempoAgotado } from "../../src/puertos/proveedor-pagos.ts";
import { auditar } from "../../src/worker/auditar.ts";
import { procesar } from "../../src/worker/procesar.ts";
import {
  conCancelaciones,
  interceptando,
  sinCondicionSiNoExiste,
  tablaDePrueba,
} from "./ayudas.ts";
import {
  conProveedor,
  correr,
  crearMundo,
  encenderAvisos,
  foto,
  mensaje,
  midiendoContador,
  type Mundo,
  reservar,
} from "./mundo.ts";

const datos = tablaDePrueba();

const todoHecho = { cupo: "HECHO", cobro: "HECHO", guia: "HECHO", aviso: "HECHO" };
const nada = { ataques: 0, cobrosDobles: 0, reservasPerdidas: 0 };

async function eventos(reservaId: string, codigo: string) {
  return (await listarEventos(datos, reservaId)).filter((e) => e.codigo === codigo);
}

async function sinCupos(sesionId: string) {
  await datos.doc.send(
    new UpdateCommand({
      TableName: datos.tabla,
      Key: { PK: `SES#${sesionId}`, SK: "META" },
      UpdateExpression: "SET cuposDisponibles = :cero",
      ExpressionAttributeValues: { ":cero": 0 },
    }),
  );
}

/** Retiene las primeras `n` llamadas a cobrar hasta que han llegado todas. */
function juntando(mundo: Mundo, n: number): Mundo {
  let llegaron = 0;
  const todas = Promise.withResolvers<void>();
  return conProveedor(mundo, {
    cobrar: async (...args) => {
      if (++llegaron === n) todas.resolve();
      await todas.promise;
      return mundo.proveedor.cobrar(...args);
    },
  });
}

/** Entrega a la vez los dos mensajes de cobro de un doble clic. */
async function dobleClicALaVez(mundo: Mundo) {
  const { reservaId } = await reservar(mundo, { sabotajes: ["DOBLE_CLIC"] });
  for (const { mensaje: m } of mundo.cola.pendientes.splice(0)) await procesar(mundo, m);
  const [a, b] = mundo.cola.pendientes.splice(0);
  const juntos = juntando(mundo, 2);
  await Promise.all([procesar(juntos, a!.mensaje), procesar(juntos, b!.mensaje)]);
  await correr(mundo);
  return reservaId;
}

describe("casos con defensas", () => {
  it("sin sabotaje: confirmada, 1 cobro, aviso enviado, 9 cupos", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);
    const { reservaId } = await reservar(mundo);

    await correr(mundo);

    expect(await foto(mundo, reservaId)).toEqual({
      estado: "CONFIRMADA",
      motivo: undefined,
      pasos: todoHecho,
      auditada: true,
      activa: false,
      cobros: ["CAPTURADO"],
      movimientos: ["CARGO"],
      cupos: 9,
      eventos: [
        "AVISO_ENVIADO",
        "COBRO_HECHO",
        "CUPO_APARTADO",
        "GUIA_CONFIRMADO",
        "RESERVA_CREADA",
      ],
    });
    expect(await contado()).toEqual({ ...nada, reservas: 1 });
  });

  it("entre un paso y el siguiente espera 1 s", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    const esperas: [string, number][] = [];

    while (mundo.cola.pendientes.length) {
      await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
      for (const p of mundo.cola.pendientes) esperas.push([p.mensaje.paso, p.esperaSegundos]);
    }

    expect(esperas).toEqual([
      ["cobro", 1],
      ["guia", 1],
      ["aviso", 1],
    ]);
    expect((await leerReserva(datos, reservaId))?.pasos.aviso.intentos).toBe(1);
  });

  it("DOBLE_CLIC: 1 reserva, 1 cobro y al menos 1 PETICION_REPETIDA", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);

    const reservaId = await dobleClicALaVez(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: todoHecho,
      movimientos: ["CARGO"],
      cupos: 9,
    });
    expect(await eventos(reservaId, "PETICION_REPETIDA")).toHaveLength(1);
    expect(await eventos(reservaId, "COBRO_REPETIDO_EVITADO")).toHaveLength(1);
    expect(await eventos(reservaId, "COBRO_HECHO")).toHaveLength(1);
    expect(await contado()).toEqual({ ...nada, reservas: 1, ataques: 1 });
  });

  it("COBRO_CAE: reintenta a los 2 y 4 s, devuelve el dinero y libera el cupo", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo, { sabotajes: ["COBRO_CAE"] });
    const esperasCobro: number[] = [];

    while (mundo.cola.pendientes.length) {
      const { mensaje: m, esperaSegundos } = mundo.cola.pendientes.shift()!;
      if (m.paso === "cobro") esperasCobro.push(esperaSegundos);
      await procesar(mundo, m);
    }

    expect(esperasCobro).toEqual([1, 2, 4]);
    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      motivo: "COBRO_SIN_CONFIRMAR",
      pasos: { cupo: "COMPENSADO", cobro: "FALLIDO", guia: "PENDIENTE", aviso: "PENDIENTE" },
      cobros: ["REEMBOLSADO"],
      movimientos: ["CARGO", "DEVOLUCION"],
      cupos: 10,
      auditada: true,
    });
    const sinRespuesta = await eventos(reservaId, "COBRO_SIN_RESPUESTA");
    expect(sinRespuesta.map((e) => e.intento)).toEqual([1, 2, 3]);
    expect((await leerReserva(datos, reservaId))?.pasos.cobro.intentos).toBe(3);
    const todos = (await listarEventos(datos, reservaId)).map((e) => e.codigo);
    expect(todos.indexOf("DINERO_DEVUELTO")).toBeLessThan(todos.indexOf("CUPO_LIBERADO"));
    expect(todos.indexOf("DINERO_DEVUELTO")).toBeGreaterThan(-1);
  });

  it("COBRO_CAE sin que llegara a cobrar: no dice que devolvió dinero", async () => {
    const mundo = crearMundo(datos);
    const mudo = conProveedor(mundo, {
      cobrar: async () => {
        throw new TiempoAgotado();
      },
    });
    const { reservaId } = await reservar(mudo);

    await correr(mudo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      cobros: ["ANULADO"],
      movimientos: [],
      cupos: 10,
    });
    expect(await eventos(reservaId, "DINERO_DEVUELTO")).toEqual([]);
  });

  it("AVISOS_APAGADOS: queda en espera y al encender se envía, sin volver a contar", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);
    const { reservaId } = await reservar(mundo, { sabotajes: ["AVISOS_APAGADOS"] });

    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: { ...todoHecho, aviso: "EN_ESPERA" },
      auditada: true,
    });
    const fallos = await eventos(reservaId, "AVISO_FALLO");
    expect(fallos.map((e) => e.intento)).toEqual([1, 2, 3]);

    await encenderAvisos(mundo, reservaId);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({ pasos: todoHecho });
    expect(await contado()).toEqual({ ...nada, reservas: 1, ataques: 1 });
  });

  it("los tres juntos: cancelada, 0 capturados, 10 cupos", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);
    const sabotajes = ["DOBLE_CLIC", "COBRO_CAE", "AVISOS_APAGADOS"] as const;
    const { reservaId } = await reservar(mundo, { sabotajes: [...sabotajes] });

    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      cobros: ["REEMBOLSADO"],
      movimientos: ["CARGO", "DEVOLUCION"],
      cupos: 10,
    });
    expect(await contado()).toEqual({ ...nada, reservas: 1, ataques: 3 });
  });

  it("sin cupos: cancelada y 0 cobros", async () => {
    const mundo = crearMundo(datos);
    const { reservaId, sesionId } = await reservar(mundo);
    await sinCupos(sesionId);

    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      motivo: "SIN_CUPO",
      cobros: [],
      cupos: 0,
      auditada: true,
      eventos: ["RESERVA_CREADA", "SIN_CUPO"],
    });
  });

  it.each([[[]], [["COBRO_CAE" as const]], [["AVISOS_APAGADOS" as const]]])(
    "cada mensaje entregado dos veces da lo mismo (%s)",
    async (sabotajes) => {
      const mundo = crearMundo(datos);
      const unaVez = await reservar(mundo, { sabotajes });
      await correr(mundo);
      const esperado = await foto(mundo, unaVez.reservaId);
      const contado = await midiendoContador(datos);

      const dosVeces = await reservar(mundo, { sabotajes });
      await correr(mundo, { entregas: 2 });

      expect(await foto(mundo, dosVeces.reservaId)).toEqual(esperado);
      expect(await contado()).toMatchObject({ reservas: 1, cobrosDobles: 0 });
    },
  );
});

describe("dos mensajes a la vez", () => {
  it("un cobro que llega después del reembolso no captura", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    // Mientras este mensaje está por cobrar, otro agota sus intentos y compensa.
    const atrasado = conProveedor(mundo, {
      cobrar: async (...args) => {
        const otro = conProveedor(mundo, {
          cobrar: async () => {
            throw new TiempoAgotado();
          },
        });
        await procesar(otro, mensaje(reservaId, "cobro", 3));
        return mundo.proveedor.cobrar(...args);
      },
    });

    await procesar(atrasado, mensaje(reservaId, "cobro"));
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      cobros: ["ANULADO"],
      movimientos: [],
      cupos: 10,
    });
  });

  it("si uno cobra mientras otro agota sus intentos, se confirma sin reembolso", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    const agotado = conProveedor(mundo, {
      cobrar: async () => {
        await procesar(mundo, mensaje(reservaId, "cobro"));
        throw new TiempoAgotado();
      },
    });

    await procesar(agotado, mensaje(reservaId, "cobro", 3));
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      movimientos: ["CARGO"],
      cupos: 9,
    });
    expect(await eventos(reservaId, "COMPENSACION_INICIADA")).toEqual([]);
  });

  it("con el proveedor roto y DOBLE_CLIC, cobrosDobles sube", async () => {
    const mundo = crearMundo(datos, sinCondicionSiNoExiste(datos));
    const contado = await midiendoContador(datos);

    const reservaId = await dobleClicALaVez(mundo);

    expect((await foto(mundo, reservaId)).movimientos).toEqual(["CARGO", "CARGO"]);
    expect(await contado()).toMatchObject({ reservas: 1, cobrosDobles: 1 });
  });

  it("dos cupos apartados a la vez, con cupos libres, nunca dan SIN_CUPO", async () => {
    const mundo = crearMundo(datos);
    const a = await reservar(mundo);
    const b = await reservar(mundo, { sesionId: a.sesionId });

    const [ma, mb] = mundo.cola.pendientes.splice(0);
    await Promise.all([procesar(mundo, ma!.mensaje), procesar(mundo, mb!.mensaje)]);
    await correr(mundo);

    for (const { reservaId } of [a, b]) {
      expect((await foto(mundo, reservaId)).estado).toBe("CONFIRMADA");
    }
  });

  it("un conflicto en los cupos de la sesión no es SIN_CUPO", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    const simulado = conCancelaciones(datos, [{ 1: "TransactionConflict" }]);

    await procesar({ ...mundo, datos: simulado.datos }, mundo.cola.pendientes.shift()!.mensaje);

    expect((await leerReserva(datos, reservaId))?.pasos.cupo.estado).toBe("HECHO");
  });
});

describe("reenvíos con el mismo intento", () => {
  const ocupado = async () => {
    throw new ProveedorOcupado();
  };
  const mudo = async () => {
    throw new TiempoAgotado();
  };
  const onceMinutosDespues = () => new Date(Date.now() + 11 * 60_000);

  async function hastaCobro(mundo: Mundo, sabotajes: "COBRO_CAE"[] = []) {
    const { reservaId } = await reservar(mundo, { sabotajes });
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    mundo.cola.pendientes.splice(0);
    return reservaId;
  }

  it("proveedor ocupado al cobrar: 2 s, sin gastar intentos ni dejar evento", async () => {
    const mundo = crearMundo(datos);
    const reservaId = await hastaCobro(mundo);
    const antes = await listarEventos(datos, reservaId);

    await procesar(conProveedor(mundo, { cobrar: ocupado }), mensaje(reservaId, "cobro", 3));

    expect(mundo.cola.pendientes).toEqual([
      { mensaje: mensaje(reservaId, "cobro", 3), esperaSegundos: 2 },
    ]);
    expect(await listarEventos(datos, reservaId)).toEqual(antes);
    expect((await leerReserva(datos, reservaId))?.estado).toBe("EN_PROCESO");
  });

  it.each([
    ["no responde", mudo, 4],
    ["está ocupado", ocupado, 2],
  ])("si el proveedor %s al reembolsar, reenvía y luego termina", async (_c, falla, espera) => {
    const mundo = crearMundo(datos);
    const reservaId = await hastaCobro(mundo, ["COBRO_CAE"]);
    const roto = conProveedor(mundo, { reembolsar: falla });

    await procesar(roto, mensaje(reservaId, "cobro", 3));

    expect(mundo.cola.pendientes).toEqual([
      { mensaje: mensaje(reservaId, "cobro", 3), esperaSegundos: espera },
    ]);
    expect((await leerReserva(datos, reservaId))?.estado).toBe("COMPENSANDO");
    await correr(mundo);
    expect(await foto(mundo, reservaId)).toMatchObject({ estado: "CANCELADA", cupos: 10 });
  });

  it.each([
    ["cobrar ocupado", { cobrar: ocupado }],
    ["reembolsar sin respuesta", { cobrar: mudo, reembolsar: mudo }],
  ])("pasados 10 minutos ya no reenvía (%s)", async (_c, fallos) => {
    const mundo = crearMundo(datos);
    const reservaId = await hastaCobro(mundo);

    const tarde = { ...conProveedor(mundo, fallos), ahora: onceMinutosDespues };
    await procesar(tarde, mensaje(reservaId, "cobro", 3));

    expect(mundo.cola.pendientes).toEqual([]);
  });

  it.each([
    ["reenvía con 1 s", () => new Date(), 1],
    ["no reenvía pasados 10 minutos", onceMinutosDespues, 0],
  ])("con un conflicto que no se resuelve %s", async (_c, ahora, enviados) => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    const { mensaje: m } = mundo.cola.pendientes.shift()!;
    const simulado = conCancelaciones(datos, Array(20).fill({ 1: "TransactionConflict" }));

    await procesar({ ...mundo, datos: simulado.datos, ahora }, m);

    expect(mundo.cola.pendientes).toEqual(
      enviados ? [{ mensaje: mensaje(reservaId, "cupo"), esperaSegundos: 1 }] : [],
    );
  });

  it("un error inesperado del proveedor se lanza, sin reenviar", async () => {
    const mundo = crearMundo(datos);
    const reservaId = await hastaCobro(mundo);
    const roto = conProveedor(mundo, {
      cobrar: async () => {
        throw new TypeError("roto");
      },
    });

    await expect(procesar(roto, mensaje(reservaId, "cobro"))).rejects.toThrow("roto");
    expect(mundo.cola.pendientes).toEqual([]);
  });
});

describe("mensajes que no tocan", () => {
  it.each([
    ["de una reserva que no existe", mensaje(randomUUID(), "cupo")],
    ["adelantado", null],
  ])("no hace nada con uno %s", async (_caso, suelto) => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    mundo.cola.pendientes.splice(0);

    await procesar(mundo, suelto ?? mensaje(reservaId, "guia"));

    expect(mundo.cola.pendientes).toEqual([]);
    expect(await eventos(reservaId, "GUIA_CONFIRMADO")).toEqual([]);
  });
});

describe("auditar", () => {
  it("repetida, el contador suma una sola vez", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);
    const { reservaId } = await reservar(mundo);
    await correr(mundo);

    await auditar(mundo, reservaId);
    await Promise.all([auditar(mundo, reservaId), auditar(mundo, reservaId)]);

    expect(await contado()).toMatchObject({ reservas: 1 });
  });

  it("tres a la vez sobre una reserva sin auditar, suman una sola vez", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    await correr(mundo);
    await datos.doc.send(
      new UpdateCommand({
        TableName: datos.tabla,
        Key: { PK: `RES#${reservaId}`, SK: "META" },
        UpdateExpression: "REMOVE auditada",
      }),
    );
    const contado = await midiendoContador(datos);

    await Promise.all([1, 2, 3].map(() => auditar(mundo, reservaId)));

    expect(await contado()).toMatchObject({ reservas: 1 });
  });

  it("con prueba: true no suma al contador, pero cierra la reserva", async () => {
    const mundo = crearMundo(datos);
    const contado = await midiendoContador(datos);
    const { reservaId } = await reservar(mundo, { prueba: true, sabotajes: ["COBRO_CAE"] });

    await correr(mundo);

    expect(await contado()).toEqual({ ...nada, reservas: 0 });
    expect(await foto(mundo, reservaId)).toMatchObject({ auditada: true, activa: false });
  });
});

describe("defensas entre dos mensajes", () => {
  /** Deja una reserva con el cupo apartado y el mensaje de cobro fuera de la cola. */
  async function conCupo(mundo: Mundo, sabotajes: "COBRO_CAE"[] = []) {
    const { reservaId, sesionId } = await reservar(mundo, { sabotajes });
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    mundo.cola.pendientes.splice(0);
    return { reservaId, sesionId };
  }

  it("dos compensaciones a la vez liberan un solo cupo", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await conCupo(mundo, ["COBRO_CAE"]);
    let llegaron = 0;
    const todas = Promise.withResolvers<void>();
    const juntos = conProveedor(mundo, {
      reembolsar: async (...args) => {
        if (++llegaron === 2) todas.resolve();
        await todas.promise;
        return mundo.proveedor.reembolsar(...args);
      },
    });

    const ultimo = mensaje(reservaId, "cobro", 3);
    await Promise.all([procesar(juntos, ultimo), procesar(juntos, ultimo)]);

    expect(llegaron).toBe(2);
    expect((await foto(mundo, reservaId)).cupos).toBe(10);
    expect(await eventos(reservaId, "DINERO_DEVUELTO")).toHaveLength(1);
    expect(await eventos(reservaId, "CUPO_LIBERADO")).toHaveLength(1);
  });

  it("si encienden los avisos durante el último intento, el aviso sale", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo, { sabotajes: ["AVISOS_APAGADOS"] });
    while (mundo.cola.pendientes[0]!.mensaje.paso !== "aviso") {
      await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    }
    mundo.cola.pendientes.splice(0);
    let encendidos = false;
    const alPonerEnEspera = interceptando(datos, async () => {
      if (encendidos) return;
      encendidos = true;
      await encenderAvisos(mundo, reservaId);
    });

    // El mensaje viejo leyó los avisos apagados; se encienden antes de que escriba.
    await procesar({ ...mundo, datos: alPonerEnEspera }, mensaje(reservaId, "aviso", 3));
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({ pasos: todoHecho });
    expect(await eventos(reservaId, "AVISO_EN_ESPERA")).toEqual([]);
  });

  it("SIN_CUPO no cancela una reserva que ya apartó su cupo", async () => {
    const mundo = crearMundo(datos);
    const { reservaId, sesionId } = await reservar(mundo);
    const { mensaje: cupo } = mundo.cola.pendientes.shift()!;
    await sinCupos(sesionId);
    let adelantado = false;
    // Entre el fallo por falta de cupos y la anotación, se libera uno y otro mensaje lo aparta.
    const adelantandose = interceptando(datos, async (comando) => {
      const anota = comando.input.TransactItems?.some((e) => e.Put?.Item?.codigo === "SIN_CUPO");
      if (!anota || adelantado) return;
      adelantado = true;
      await datos.doc.send(
        new UpdateCommand({
          TableName: datos.tabla,
          Key: { PK: `SES#${sesionId}`, SK: "META" },
          UpdateExpression: "SET cuposDisponibles = :uno",
          ExpressionAttributeValues: { ":uno": 1 },
        }),
      );
      await procesar(mundo, cupo);
    });

    await procesar({ ...mundo, datos: adelantandose }, cupo);
    await correr(mundo);

    expect(adelantado).toBe(true);
    expect(await foto(mundo, reservaId)).toMatchObject({ estado: "CONFIRMADA", cupos: 0 });
    expect(await eventos(reservaId, "SIN_CUPO")).toEqual([]);
  });
});

describe("el contador mide el daño real", () => {
  it.each([
    [
      "cancelada con un cargo sin devolver",
      "CANCELADA",
      ["COBRO_CAE" as const],
      { reembolsar: async () => ({ estado: "REEMBOLSADO" as const, repetido: false }) },
    ],
    [
      "confirmada sin cargo",
      "CONFIRMADA",
      [],
      { cobrar: async () => ({ estado: "CAPTURADO" as const, repetido: false }) },
    ],
  ])("%s cuenta como reserva perdida", async (_caso, estado, sabotajes, mentira) => {
    const mundo = conProveedor(crearMundo(datos), mentira);
    const contado = await midiendoContador(datos);
    const { reservaId } = await reservar(mundo, { sabotajes });

    await correr(mundo);

    expect((await foto(mundo, reservaId)).estado).toBe(estado);
    expect(await contado()).toMatchObject({ reservas: 1, reservasPerdidas: 1 });
  });
});

describe("ajustes 3.3", () => {
  /** Un cliente al que le falla todo UpdateItem. */
  function sinUpdates(mundo: Mundo): Mundo {
    const doc = Object.create(datos.doc) as typeof datos.doc;
    doc.send = (async (comando: Parameters<typeof datos.doc.send>[0]) => {
      if (comando instanceof UpdateCommand) throw new Error("sin capacidad");
      return datos.doc.send(comando);
    }) as typeof datos.doc.send;
    return { ...mundo, datos: { ...datos, doc } };
  }

  it("si no se puede guardar el intento, el paso sigue", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);

    await procesar(sinUpdates(mundo), mundo.cola.pendientes.shift()!.mensaje);

    const reserva = await leerReserva(datos, reservaId);
    expect(reserva?.pasos.cupo).toEqual({ estado: "HECHO", intentos: 0 });
  });

  it("pasados 10 minutos, con la reserva ya auditada lanza el error", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo, { sabotajes: ["AVISOS_APAGADOS"] });
    await correr(mundo);
    await encenderAvisos(mundo, reservaId);
    const { mensaje: m } = mundo.cola.pendientes.shift()!;
    const simulado = conCancelaciones(datos, Array(20).fill({ 1: "TransactionConflict" }));
    const tarde = () => new Date(Date.now() + 11 * 60_000);

    const procesando = procesar({ ...mundo, datos: simulado.datos, ahora: tarde }, m);

    await expect(procesando).rejects.toThrow(ConflictoPersistente);
    expect(mundo.cola.pendientes).toEqual([]);
  });

  it("auditar no vuelve a crear una reserva que el TTL ya borró", async () => {
    const mundo = crearMundo(datos);
    const { reservaId } = await reservar(mundo);
    await correr(mundo);
    const clave = { PK: `RES#${reservaId}`, SK: "META" };
    await datos.doc.send(
      new UpdateCommand({
        TableName: datos.tabla,
        Key: clave,
        UpdateExpression: "REMOVE auditada",
      }),
    );
    const contado = await midiendoContador(datos);
    const borrando = interceptando(datos, () =>
      datos.doc.send(new DeleteCommand({ TableName: datos.tabla, Key: clave })),
    );

    await auditar({ ...mundo, datos: borrando }, reservaId);

    expect(await leerReserva(datos, reservaId)).toBeNull();
    expect(await contado()).toMatchObject({ reservas: 0 });
  });
});
