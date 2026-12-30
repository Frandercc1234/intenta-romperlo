import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { MensajeCola, Sabotaje } from "@intenta-romperlo/compartido";
import { describe, expect, it } from "vitest";
import { listarEventos } from "../../src/datos/eventos.ts";
import { leerReserva } from "../../src/datos/reservas.ts";
import { procesar } from "../../src/worker/procesar.ts";
import { conCancelaciones, tablaDePrueba } from "./ayudas.ts";
import { correr, crearMundo, foto, midiendoContador, type Mundo } from "./mundo.ts";
import { reservarSinDefensas } from "./sin-defensas-mundo.ts";

const datos = tablaDePrueba();

const todoHecho = { cupo: "HECHO", cobro: "HECHO", guia: "HECHO", aviso: "HECHO" };
const sinCambios = { reservas: 0, ataques: 0, cobrosDobles: 0, reservasPerdidas: 0 };

async function codigos(reservaId: string) {
  return (await listarEventos(datos, reservaId)).map((e) => e.codigo);
}
const veces = async (reservaId: string, codigo: string) =>
  (await codigos(reservaId)).filter((c) => c === codigo).length;

/** Entrega uno a uno y anota cada mensaje con su espera. */
async function entregando(mundo: Mundo) {
  const vistos: (MensajeCola & { espera: number })[] = [];
  while (mundo.cola.pendientes.length > 0) {
    const { mensaje, esperaSegundos } = mundo.cola.pendientes.shift()!;
    vistos.push({ ...mensaje, espera: esperaSegundos });
    await procesar(mundo, mensaje);
  }
  return vistos;
}

/** Entrega a la vez todo lo que haya en la cola, ronda tras ronda. */
async function aLaVez(mundo: Mundo) {
  while (mundo.cola.pendientes.length > 0) {
    const ronda = mundo.cola.pendientes.splice(0);
    await Promise.all(ronda.map((p) => procesar(mundo, p.mensaje)));
  }
}

/** La cadena del primer clic termina entera antes de que empiece la del segundo. */
async function unoTrasOtro(mundo: Mundo) {
  const segundo = mundo.cola.pendientes.pop()!;
  await correr(mundo);
  mundo.cola.pendientes.push(segundo);
  await correr(mundo);
}

async function caso(sabotajes: Sabotaje[] = []) {
  const mundo = crearMundo(datos);
  const contado = await midiendoContador(datos);
  const { reservaId, sesionId } = await reservarSinDefensas(mundo, { sabotajes });
  return { mundo, contado, reservaId, sesionId };
}

describe("sin defensas", () => {
  it("sin sabotaje: 1 cargo y todo HECHO, porque el sistema ingenuo parece funcionar", async () => {
    const { mundo, contado, reservaId } = await caso();

    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: todoHecho,
      movimientos: ["CARGO"],
      cupos: 9,
      auditada: true,
      activa: false,
    });
    expect(await contado()).toEqual(sinCambios);
  });

  it.each([
    ["a la vez", aLaVez],
    ["uno detrás del otro", unoTrasOtro],
  ])("DOBLE_CLIC %s: exactamente 2 cargos y 0 devoluciones", async (_caso, entregar) => {
    const { mundo, contado, reservaId } = await caso(["DOBLE_CLIC"]);

    await entregar(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: todoHecho,
      cobros: ["CAPTURADO", "CAPTURADO"],
      movimientos: ["CARGO", "CARGO"],
      cupos: 9,
      auditada: true,
    });
    expect(await veces(reservaId, "COBRO_HECHO")).toBe(1);
    expect(await veces(reservaId, "COBRO_REPETIDO_EVITADO")).toBe(0);
    expect(await veces(reservaId, "PETICION_REPETIDA")).toBe(1);
    expect(await contado()).toEqual(sinCambios);
  });

  it("COBRO_CAE: 3 cargos, cancelada, abandonada y con el cupo bloqueado", async () => {
    const { mundo, contado, reservaId } = await caso(["COBRO_CAE"]);

    const vistos = await entregando(mundo);

    expect(vistos.filter((m) => m.paso === "cobro").map((m) => m.espera)).toEqual([1, 2, 4]);
    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      motivo: "COBRO_SIN_CONFIRMAR",
      pasos: { cupo: "HECHO", cobro: "FALLIDO", guia: "PENDIENTE", aviso: "PENDIENTE" },
      movimientos: ["CARGO", "CARGO", "CARGO"],
      cupos: 9,
      auditada: true,
    });
    expect(await veces(reservaId, "RESERVA_ABANDONADA")).toBe(1);
    expect(await veces(reservaId, "COMPENSACION_INICIADA")).toBe(0);
    expect(await veces(reservaId, "DINERO_DEVUELTO")).toBe(0);
    expect(await veces(reservaId, "CUPO_LIBERADO")).toBe(0);
    expect(await contado()).toEqual(sinCambios);
  });

  it("AVISOS_APAGADOS: un solo intento, aviso FALLIDO y AVISO_PERDIDO", async () => {
    const { mundo, contado, reservaId } = await caso(["AVISOS_APAGADOS"]);

    const vistos = await entregando(mundo);

    expect(vistos.filter((m) => m.paso === "aviso")).toHaveLength(1);
    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: { ...todoHecho, aviso: "FALLIDO" },
      movimientos: ["CARGO"],
      auditada: true,
    });
    expect(await veces(reservaId, "AVISO_PERDIDO")).toBe(1);
    expect(await veces(reservaId, "AVISO_FALLO")).toBe(0);
    expect(await veces(reservaId, "AVISO_EN_ESPERA")).toBe(0);
    expect(await contado()).toEqual(sinCambios);
  });

  it("un aviso repetido de una reserva con el aviso perdido solo pide auditar", async () => {
    const { mundo, reservaId } = await caso(["AVISOS_APAGADOS"]);
    await correr(mundo);

    await procesar(mundo, { reservaId, paso: "aviso", intento: 1 });

    expect(mundo.cola.pendientes).toEqual([
      { mensaje: { reservaId, paso: "auditar", intento: 1 }, esperaSegundos: 5 },
    ]);
    expect(await veces(reservaId, "AVISO_PERDIDO")).toBe(1);
  });

  it.each([
    ["sin sabotaje", [], false],
    ["con COBRO_CAE", ["COBRO_CAE"], false],
    ["con AVISOS_APAGADOS", ["AVISOS_APAGADOS"], false],
    ["sin cupos", [], true],
  ] as [string, Sabotaje[], boolean][])(
    "%s: audita con un mensaje aparte a los 5 s, y repetirlo no cambia nada",
    async (_caso, sabotajes, lleno) => {
      const { mundo, contado, reservaId, sesionId } = await caso(sabotajes);
      if (lleno) {
        await datos.doc.send(
          new UpdateCommand({
            TableName: datos.tabla,
            Key: { PK: `SES#${sesionId}`, SK: "META" },
            UpdateExpression: "SET cuposDisponibles = :cero",
            ExpressionAttributeValues: { ":cero": 0 },
          }),
        );
      }
      while (mundo.cola.pendientes[0]!.mensaje.paso !== "auditar") {
        await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
      }
      const [auditoria, ...resto] = mundo.cola.pendientes.splice(0);

      expect(resto).toEqual([]);
      expect(auditoria).toEqual({
        mensaje: { reservaId, paso: "auditar", intento: 1 },
        esperaSegundos: 5,
      });
      expect((await leerReserva(datos, reservaId))?.auditada).toBeUndefined();

      await procesar(mundo, auditoria!.mensaje);
      const primera = await foto(mundo, reservaId);
      await procesar(mundo, auditoria!.mensaje);

      expect(primera.auditada).toBe(true);
      expect(await foto(mundo, reservaId)).toEqual(primera);
      expect(mundo.cola.pendientes).toEqual([]);
      expect(await contado()).toEqual(sinCambios);
    },
  );

  it("si no puede anotar el cobro por conflicto, envía guia sin cobrar otra vez", async () => {
    const { mundo, reservaId } = await caso();
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    const { mensaje: cobro } = mundo.cola.pendientes.shift()!;
    const simulado = conCancelaciones(datos, Array(20).fill({ 0: "TransactionConflict" }));

    await procesar({ ...mundo, datos: simulado.datos }, cobro);

    expect(mundo.cola.pendientes.map((p) => p.mensaje.paso)).toEqual(["guia"]);
    expect((await foto(mundo, reservaId)).movimientos).toEqual(["CARGO"]);
  });

  it("repetir el mensaje que abandonó no cobra más", async () => {
    const { mundo, reservaId } = await caso(["COBRO_CAE"]);
    await correr(mundo);

    await procesar(mundo, { reservaId, paso: "cobro", intento: 3 });
    await correr(mundo);

    expect((await foto(mundo, reservaId)).movimientos).toEqual(["CARGO", "CARGO", "CARGO"]);
  });
});

describe("sin defensas, un fallo de DynamoDB no agrega cargos", () => {
  const enConflicto = (veces: number) =>
    conCancelaciones(datos, Array(veces).fill({ 0: "TransactionConflict" })).datos;

  /** Deja fuera de la cola el mensaje del tercer intento de cobro. */
  async function enTercerIntento() {
    const contexto = await caso(["COBRO_CAE"]);
    const { mundo } = contexto;
    while (mundo.cola.pendientes[0]!.mensaje.intento < 3) {
      await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    }
    return { ...contexto, ultimo: mundo.cola.pendientes.shift()!.mensaje };
  }

  it("si el conflicto al abandonar dura, insiste en el mismo mensaje y abandona", async () => {
    const { mundo, reservaId, ultimo } = await enTercerIntento();

    await procesar({ ...mundo, datos: enConflicto(8) }, ultimo);

    expect(mundo.cola.pendientes.map((p) => p.mensaje.paso)).toEqual(["auditar"]);
    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CANCELADA",
      movimientos: ["CARGO", "CARGO", "CARGO"],
    });
  });

  it("si no llega a abandonar, no reenvía el cobro", async () => {
    const { mundo, reservaId, ultimo } = await enTercerIntento();

    await procesar({ ...mundo, datos: enConflicto(100) }, ultimo);

    expect(mundo.cola.pendientes).toEqual([]);
    expect((await foto(mundo, reservaId)).movimientos).toEqual(["CARGO", "CARGO", "CARGO"]);
  });

  it("si el conflicto al anotar el cobro pasa, lo anota y termina con 1 cargo", async () => {
    const { mundo, reservaId } = await caso();
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    const { mensaje: cobro } = mundo.cola.pendientes.shift()!;

    await procesar({ ...mundo, datos: enConflicto(8) }, cobro);
    await correr(mundo);

    expect(await foto(mundo, reservaId)).toMatchObject({
      estado: "CONFIRMADA",
      pasos: todoHecho,
      movimientos: ["CARGO"],
    });
  });

  it("si no puede guardar COBRO_SIN_RESPUESTA, sigue con el siguiente intento", async () => {
    const { mundo, reservaId } = await caso(["COBRO_CAE"]);
    await procesar(mundo, mundo.cola.pendientes.shift()!.mensaje);
    const { mensaje: cobro } = mundo.cola.pendientes.shift()!;
    const doc = Object.create(datos.doc) as typeof datos.doc;
    doc.send = (async (comando: Parameters<typeof datos.doc.send>[0]) => {
      if (comando instanceof PutCommand) throw new Error("sin capacidad");
      return datos.doc.send(comando);
    }) as typeof datos.doc.send;

    await procesar({ ...mundo, datos: { ...datos, doc } }, cobro);

    expect(mundo.cola.pendientes.map((p) => p.mensaje.intento)).toEqual([2]);
    expect((await foto(mundo, reservaId)).movimientos).toEqual(["CARGO"]);
  });

  it("DOBLE_CLIC y COBRO_CAE a la vez: de 3 a 6 cargos, ninguna devolución", async () => {
    const { mundo, reservaId } = await caso(["DOBLE_CLIC", "COBRO_CAE"]);

    await aLaVez(mundo);

    const final = await foto(mundo, reservaId);
    expect(final).toMatchObject({ estado: "CANCELADA", auditada: true, cupos: 9 });
    expect(final.movimientos.length).toBeGreaterThanOrEqual(3);
    expect(final.movimientos.length).toBeLessThanOrEqual(6);
    expect(final.movimientos).not.toContain("DEVOLUCION");
  });
});
