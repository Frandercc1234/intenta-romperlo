import { randomUUID } from "node:crypto";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, it } from "vitest";
import { listarEventos } from "../../src/datos/eventos.ts";
import { crearReserva, leerReserva, type NuevaReserva } from "../../src/datos/reservas.ts";
import { crearSesion, leerSesion } from "../../src/datos/sesiones.ts";
import { conCancelaciones, contenido, EN, tablaDePrueba } from "./ayudas.ts";

const datos = tablaDePrueba();

// Cada prueba usa su propio día para no compartir el límite diario.
let dias = 0;
const otroDia = () => new Date(Date.UTC(2030, 0, ++dias, 12));

const peticion = (sesionId: string): NuevaReserva => ({
  sesionId,
  clave: randomUUID(),
  sabotajes: [],
  defensas: true,
  prueba: false,
});

async function sesionNueva(ahora: Date) {
  return (await crearSesion(datos, ahora)).sesionId;
}

async function crear(nueva: NuevaReserva, ahora: Date) {
  const resultado = await crearReserva(datos, nueva, ahora);
  if (!resultado.ok) throw new Error(resultado.error);
  return resultado;
}

async function totalDelDia(ahora: Date) {
  const clave = { PK: `LIMITE#${ahora.toISOString().slice(0, 10)}`, SK: "META" };
  const { Item } = await datos.doc.send(
    new GetCommand({ TableName: datos.tabla, Key: clave, ConsistentRead: true }),
  );
  return (Item?.total as number | undefined) ?? 0;
}

async function ponerTotalDelDia(ahora: Date, total: number) {
  const item = { PK: `LIMITE#${ahora.toISOString().slice(0, 10)}`, SK: "META", total };
  await datos.doc.send(new PutCommand({ TableName: datos.tabla, Item: item }));
}

describe("crearSesion", () => {
  it("empieza con 10 cupos y ninguna reserva", async () => {
    const sesion = await crearSesion(datos, otroDia());

    expect(sesion).toMatchObject({ cuposDisponibles: 10, reservasCreadas: 0 });
    expect(await leerSesion(datos, sesion.sesionId)).toEqual(sesion);
  });

  it("devuelve null si la sesión no existe", async () => {
    expect(await leerSesion(datos, randomUUID())).toBeNull();
  });
});

describe("crearReserva", () => {
  it("guarda la reserva en proceso con su evento y suma los contadores", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const nueva = { ...peticion(sesionId), sabotajes: ["AVISOS_APAGADOS" as const] };

    const { reserva, repetida } = await crear(nueva, ahora);

    const pendiente = { estado: "PENDIENTE", intentos: 0 };
    expect(repetida).toBe(false);
    expect(await leerReserva(datos, reserva.reservaId)).toEqual(reserva);
    expect(reserva).toEqual({
      reservaId: reserva.reservaId,
      sesionId,
      estado: "EN_PROCESO",
      sabotajes: ["AVISOS_APAGADOS"],
      defensas: true,
      avisosApagados: true,
      prueba: false,
      pasos: { cupo: pendiente, cobro: pendiente, guia: pendiente, aviso: pendiente },
      monto: 85,
      creadaEn: ahora.toISOString(),
      activa: "1",
      expira: ahora.getTime() / 1000 + 24 * 3600,
    });
    expect(await listarEventos(datos, reserva.reservaId)).toEqual([
      { codigo: "RESERVA_CREADA", paso: "cupo", fecha: ahora.toISOString() },
    ]);
    expect((await leerSesion(datos, sesionId))?.reservasCreadas).toBe(1);
    expect(await totalDelDia(ahora)).toBe(1);
  });

  it("con 20 peticiones en paralelo y la misma clave crea una sola reserva", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const nueva = peticion(sesionId);

    const resultados = await Promise.all(Array.from({ length: 20 }, () => crear(nueva, ahora)));

    expect(resultados.filter((r) => !r.repetida)).toHaveLength(1);
    const ids = new Set(resultados.map((r) => r.reserva.reservaId));
    expect(ids.size).toBe(1);
    const reservas = (await contenido(datos)).filter((i) => i.sesionId === sesionId && i.estado);
    expect(reservas).toHaveLength(1);
    expect((await leerSesion(datos, sesionId))?.reservasCreadas).toBe(1);
    expect(await totalDelDia(ahora)).toBe(1);
    const eventos = await listarEventos(datos, [...ids][0]!);
    expect(eventos.filter((e) => e.codigo === "PETICION_REPETIDA")).toHaveLength(19);
  });

  it("da LIMITE_SESION en la reserva 21 y no escribe nada", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    for (let i = 0; i < 20; i++) await crear(peticion(sesionId), ahora);
    const antes = await contenido(datos);

    const resultado = await crearReserva(datos, peticion(sesionId), ahora);

    expect(resultado).toEqual({ ok: false, error: "LIMITE_SESION" });
    expect(await contenido(datos)).toEqual(antes);
  });

  it("da LIMITE_DIARIO en la reserva 501 del día y no escribe nada", async () => {
    const ahora = otroDia();
    for (let s = 0; s < 25; s++) {
      const sesionId = await sesionNueva(ahora);
      await Promise.all(Array.from({ length: 20 }, () => crear(peticion(sesionId), ahora)));
    }
    expect(await totalDelDia(ahora)).toBe(500);
    const sesionId = await sesionNueva(ahora);
    const antes = await contenido(datos);

    const resultado = await crearReserva(datos, peticion(sesionId), ahora);

    expect(resultado).toEqual({ ok: false, error: "LIMITE_DIARIO" });
    expect(await contenido(datos)).toEqual(antes);
  }, 120_000);

  it("da SESION_NO_EXISTE y no escribe nada", async () => {
    const antes = await contenido(datos);

    const resultado = await crearReserva(datos, peticion(randomUUID()), otroDia());

    expect(resultado).toEqual({ ok: false, error: "SESION_NO_EXISTE" });
    expect(await contenido(datos)).toEqual(antes);
  });

  it("responde como repetida aunque la sesión esté en su límite", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const primera = peticion(sesionId);
    const { reserva } = await crear(primera, ahora);
    for (let i = 1; i < 20; i++) await crear(peticion(sesionId), ahora);

    const resultado = await crear(primera, ahora);

    expect(resultado).toMatchObject({ repetida: true, reserva: { reservaId: reserva.reservaId } });
  });

  it("responde como repetida aunque el día esté en su límite", async () => {
    const ahora = otroDia();
    const primera = peticion(await sesionNueva(ahora));
    const { reserva } = await crear(primera, ahora);
    await ponerTotalDelDia(ahora, 500);

    const resultado = await crear(primera, ahora);

    expect(resultado).toMatchObject({ repetida: true, reserva: { reservaId: reserva.reservaId } });
  });
});

describe("TTL", () => {
  it("la sesión, la idempotencia y el evento duran 24 h y el límite diario 48 h", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const nueva = peticion(sesionId);
    const { reserva } = await crear(nueva, ahora);

    const items = await contenido(datos);
    const horas = (PK: string, SK: string) => {
      const item = items.find((i) => i.PK === PK && String(i.SK).startsWith(SK));
      return (Number(item?.expira) - ahora.getTime() / 1000) / 3600;
    };

    expect(horas(`SES#${sesionId}`, "META")).toBe(24);
    expect(horas(`SES#${sesionId}`, `IDEM#${nueva.clave}`)).toBe(24);
    expect(horas(`RES#${reserva.reservaId}`, "EVT#")).toBe(24);
    expect(horas(`LIMITE#${ahora.toISOString().slice(0, 10)}`, "META")).toBe(48);
  });
});

describe("crearReserva con TransactionConflict", () => {
  const conflicto = (en: number) => ({ [en]: "TransactionConflict" });

  it("reintenta hasta 3 veces y termina creando la reserva", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const simulado = conCancelaciones(datos, Array(3).fill(conflicto(EN.sesion)));

    const resultado = await crearReserva(simulado.datos, peticion(sesionId), ahora);

    expect(resultado).toMatchObject({ ok: true, repetida: false });
    expect(simulado.cuenta.transacciones).toBe(4);
    expect(await totalDelDia(ahora)).toBe(1);
  });

  it.each(["ThrottlingError", "ProvisionedThroughputExceeded"])(
    "%s se reintenta igual que un conflicto",
    async (codigo) => {
      const ahora = otroDia();
      const sesionId = await sesionNueva(ahora);
      const simulado = conCancelaciones(datos, [{ [EN.limite]: codigo }]);

      const resultado = await crearReserva(simulado.datos, peticion(sesionId), ahora);

      expect(resultado).toMatchObject({ ok: true, repetida: false });
      expect(simulado.cuenta.transacciones).toBe(2);
    },
  );

  it("después de 3 reintentos da NO_DISPONIBLE y no escribe nada", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const simulado = conCancelaciones(datos, Array(10).fill(conflicto(EN.limite)));
    const antes = await contenido(datos);

    const resultado = await crearReserva(simulado.datos, peticion(sesionId), ahora);

    expect(resultado).toEqual({ ok: false, error: "NO_DISPONIBLE" });
    expect(simulado.cuenta.transacciones).toBe(4);
    expect(await contenido(datos)).toEqual(antes);
  });

  it.each([
    ["la idempotencia", conflicto(EN.idempotencia)],
    ["la sesión", conflicto(EN.sesion)],
    ["el límite diario", conflicto(EN.limite)],
    [
      "un elemento, aunque otro falle su condición",
      { [EN.idempotencia]: "TransactionConflict", [EN.sesion]: "ConditionalCheckFailed" },
    ],
  ])("un conflicto en %s no se toma por condición fallida", async (_caso, cancelacion) => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const simulado = conCancelaciones(datos, [cancelacion]);

    const resultado = await crearReserva(simulado.datos, peticion(sesionId), ahora);

    expect(resultado).toMatchObject({ ok: true, repetida: false });
    expect(simulado.cuenta.transacciones).toBe(2);
  });

  it("una repetida se reconoce aunque otro elemento traiga conflicto", async () => {
    const ahora = otroDia();
    const primera = peticion(await sesionNueva(ahora));
    const { reserva } = await crear(primera, ahora);
    const simulado = conCancelaciones(datos, [
      { [EN.idempotencia]: "ConditionalCheckFailed", [EN.limite]: "TransactionConflict" },
    ]);

    const resultado = await crearReserva(simulado.datos, primera, ahora);

    expect(resultado).toMatchObject({ repetida: true, reserva: { reservaId: reserva.reservaId } });
    expect(simulado.cuenta.transacciones).toBe(1);
  });

  it("no reintenta una cancelación por otro motivo", async () => {
    const ahora = otroDia();
    const sesionId = await sesionNueva(ahora);
    const simulado = conCancelaciones(datos, [{ [EN.reserva]: "ValidationError" }]);

    const promesa = crearReserva(simulado.datos, peticion(sesionId), ahora);

    await expect(promesa).rejects.toThrow("simulada");
    expect(simulado.cuenta.transacciones).toBe(1);
  });
});
