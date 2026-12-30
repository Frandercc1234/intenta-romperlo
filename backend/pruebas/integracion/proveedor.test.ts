import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { leerCobro } from "../../src/datos/cobros.ts";
import { listarMovimientos } from "../../src/datos/movimientos.ts";
import { ConflictoPersistente } from "../../src/datos/transaccion.ts";
import { handler } from "../../src/proveedor/handler.ts";
import { crearProveedor } from "../../src/proveedor/proveedor.ts";
import {
  conCancelaciones,
  contenido,
  interceptando,
  sinCondicionSiNoExiste,
  tablaDePrueba,
} from "./ayudas.ts";

const datos = tablaDePrueba();
const sinEspera = () => Promise.resolve();
const proveedor = crearProveedor(datos, { esperarCaida: sinEspera });

const reservaNueva = () => {
  const reservaId = randomUUID();
  return { reservaId, clave: `${reservaId}:cobro` };
};

async function tipos(reservaId: string) {
  return (await listarMovimientos(datos, reservaId)).map((m) => m.tipo);
}

const veinte = <T>(llamar: () => Promise<T>) => Promise.all(Array.from({ length: 20 }, llamar));

describe("cobrar", () => {
  it("captura y deja el cobro con su movimiento CARGO", async () => {
    const { reservaId, clave } = reservaNueva();

    expect(await proveedor.cobrar(clave, 85, false)).toEqual({
      estado: "CAPTURADO",
      repetido: false,
    });
    expect(await leerCobro(datos, clave)).toMatchObject({ estado: "CAPTURADO", monto: 85 });
    expect(await listarMovimientos(datos, reservaId)).toMatchObject([{ tipo: "CARGO", monto: 85 }]);
  });

  it("20 en paralelo con la misma clave dejan 1 CARGO", async () => {
    const { reservaId, clave } = reservaNueva();

    const respuestas = await veinte(() => proveedor.cobrar(clave, 85, false));

    expect(respuestas.filter((r) => !r.repetido)).toHaveLength(1);
    expect(new Set(respuestas.map((r) => r.estado))).toEqual(new Set(["CAPTURADO"]));
    expect(await tipos(reservaId)).toEqual(["CARGO"]);
  });

  it("dos claves distintas de la misma reserva dejan 2 CARGO", async () => {
    const { reservaId, clave } = reservaNueva();

    await proveedor.cobrar(`${clave}:${randomUUID()}`, 85, false);
    await proveedor.cobrar(`${clave}:${randomUUID()}`, 85, false);

    expect(await tipos(reservaId)).toEqual(["CARGO", "CARGO"]);
  });
});

describe("TTL", () => {
  it("el cobro y sus movimientos duran 24 h", async () => {
    const { reservaId, clave } = reservaNueva();
    const antes = Math.floor(Date.now() / 1000);

    await proveedor.cobrar(clave, 85, false);
    await proveedor.reembolsar(clave);

    const items = (await contenido(datos)).filter((i) => i.PK === `RES#${reservaId}`);
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(Number(item.expira) - antes).toBeGreaterThanOrEqual(24 * 3600);
      expect(Number(item.expira) - antes).toBeLessThan(24 * 3600 + 60);
    }
  });
});

describe("reembolsar", () => {
  it("devuelve un cobro capturado y deja un movimiento DEVOLUCION por su monto", async () => {
    const { reservaId, clave } = reservaNueva();
    await proveedor.cobrar(clave, 85, false);

    expect(await proveedor.reembolsar(clave)).toEqual({ estado: "REEMBOLSADO", repetido: false });
    expect(await leerCobro(datos, clave)).toMatchObject({ estado: "REEMBOLSADO", monto: 85 });
    expect(await listarMovimientos(datos, reservaId)).toEqual(
      expect.arrayContaining([expect.objectContaining({ tipo: "DEVOLUCION", monto: 85 })]),
    );
  });

  it("20 en paralelo dejan 1 DEVOLUCION", async () => {
    const { reservaId, clave } = reservaNueva();
    await proveedor.cobrar(clave, 85, false);

    const respuestas = await veinte(() => proveedor.reembolsar(clave));

    expect(respuestas.filter((r) => !r.repetido)).toHaveLength(1);
    expect((await tipos(reservaId)).sort()).toEqual(["CARGO", "DEVOLUCION"]);
  });

  it("sin cobro deja ANULADO, y un cobro posterior no captura", async () => {
    const { reservaId, clave } = reservaNueva();

    expect(await proveedor.reembolsar(clave)).toEqual({ estado: "ANULADO", repetido: false });
    expect(await proveedor.reembolsar(clave)).toEqual({ estado: "ANULADO", repetido: true });
    expect(await proveedor.cobrar(clave, 85, false)).toEqual({
      estado: "ANULADO",
      repetido: true,
    });
    expect(await tipos(reservaId)).toEqual([]);
  });

  it("si un cobro se cuela mientras anula, lo devuelve", async () => {
    const { reservaId, clave } = reservaNueva();
    let colado = false;
    const conCarrera = crearProveedor(
      interceptando(datos, async () => {
        if (colado) return;
        colado = true;
        await proveedor.cobrar(clave, 85, false);
      }),
    );

    expect(await conCarrera.reembolsar(clave)).toEqual({ estado: "REEMBOLSADO", repetido: false });
    expect((await tipos(reservaId)).sort()).toEqual(["CARGO", "DEVOLUCION"]);
  });
});

describe("cobrar y reembolsar a la vez", () => {
  it("50 veces, ganando unas cada uno: CARGO menos DEVOLUCION siempre termina en 0", async () => {
    const finales = new Set<string>();

    for (let i = 0; i < 50; i++) {
      const { reservaId, clave } = reservaNueva();
      // En las vueltas impares el cobro va en vuelo y llega cuando el reembolso ya escribió.
      // Sin retenerlo ganaría siempre: el reembolso lee antes de escribir y el cobro no.
      const retenido = Promise.withResolvers<void>();
      const atrasado = crearProveedor(interceptando(datos, () => retenido.promise));
      const cobro = (i % 2 ? atrasado : proveedor).cobrar(clave, 85, false);
      const reembolso = proveedor.reembolsar(clave).finally(() => retenido.resolve());

      await Promise.all([cobro, reembolso]);

      const movimientos = await tipos(reservaId);
      const cargos = movimientos.filter((t) => t === "CARGO").length;
      expect(cargos - (movimientos.length - cargos), `vuelta ${i}`).toBe(0);
      finales.add((await leerCobro(datos, clave))!.estado);
    }

    expect(finales).toEqual(new Set(["REEMBOLSADO", "ANULADO"]));
  });
});

describe("simularCaida", () => {
  it.each([
    ["en el primer cobro", 0],
    ["también cuando el cobro ya existía", 1],
  ])("espera %s, después de haber guardado el cobro", async (_caso, previos) => {
    const { reservaId, clave } = reservaNueva();
    for (let i = 0; i < previos; i++) await proveedor.cobrar(clave, 85, false);
    const alEsperar: string[][] = [];
    const lento = crearProveedor(datos, {
      esperarCaida: async () => alEsperar.push(await tipos(reservaId)),
    });

    await lento.cobrar(clave, 85, true);

    expect(alEsperar).toEqual([["CARGO"]]);
  });

  it("no espera si no se pide, ni al reembolsar", async () => {
    const { clave } = reservaNueva();
    let esperas = 0;
    const contando = crearProveedor(datos, { esperarCaida: async () => esperas++ });

    await contando.cobrar(clave, 85, false);
    await contando.reembolsar(clave);

    expect(esperas).toBe(0);
  });
});

describe("TransactionConflict", () => {
  const conflicto = { 0: "TransactionConflict" };

  it("cobrar reintenta y captura una sola vez", async () => {
    const { reservaId, clave } = reservaNueva();
    const simulado = conCancelaciones(datos, Array(3).fill(conflicto));

    const respuesta = await crearProveedor(simulado.datos).cobrar(clave, 85, false);

    expect(respuesta).toEqual({ estado: "CAPTURADO", repetido: false });
    expect(simulado.cuenta.transacciones).toBe(4);
    expect(await tipos(reservaId)).toEqual(["CARGO"]);
  });

  it.each(["cobrar", "reembolsar"] as const)(
    "%s falla después de 3 reintentos sin escribir nada",
    async (operacion) => {
      const { clave } = reservaNueva();
      const simulado = conCancelaciones(datos, Array(10).fill(conflicto));
      const roto = crearProveedor(simulado.datos);
      const antes = await contenido(datos);

      const promesa =
        operacion === "cobrar" ? roto.cobrar(clave, 85, false) : roto.reembolsar(clave);

      await expect(promesa).rejects.toThrow(ConflictoPersistente);
      // Lambda manda el nombre como tipo de error: el worker lo necesita para distinguirlo.
      await expect(promesa).rejects.toMatchObject({ name: "ConflictoPersistente" });
      expect(simulado.cuenta.transacciones).toBe(4);
      expect(await contenido(datos)).toEqual(antes);
    },
  );
});

describe("versión rota: sin la condición 'si no existe'", () => {
  it("dos cobros con la misma clave dejan 2 CARGO", async () => {
    const { reservaId, clave } = reservaNueva();
    const roto = crearProveedor(sinCondicionSiNoExiste(datos));

    await roto.cobrar(clave, 85, false);
    await roto.cobrar(clave, 85, false);

    expect(await tipos(reservaId)).toEqual(["CARGO", "CARGO"]);
    expect(await leerCobro(datos, clave)).toMatchObject({ estado: "CAPTURADO" });
  });
});

describe("handler de la Lambda", () => {
  it("usa la tabla de TABLA y el endpoint de DYNAMODB_ENDPOINT", async () => {
    vi.stubEnv("TABLA", datos.tabla);
    vi.stubEnv("DYNAMODB_ENDPOINT", process.env.DYNAMODB_ENDPOINT || "http://localhost:8000");
    const { clave } = reservaNueva();

    await handler({ operacion: "reembolsar", clave });

    expect(await leerCobro(datos, clave)).toMatchObject({ estado: "ANULADO" });
    vi.unstubAllEnvs();
  });
});
