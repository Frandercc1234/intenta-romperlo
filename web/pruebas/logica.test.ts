import { describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../src/api/cliente.ts";
import { comparables, resultadoDe } from "../src/logica/comparacion.ts";
import { elegirIdioma } from "../src/logica/idioma.ts";
import { enviarReserva, terminada } from "../src/logica/reservas.ts";
import { abrirSesion, type Almacen } from "../src/logica/sesion.ts";
import { comprobantes, recorrido } from "../src/logica/vista.ts";
import { apiFalsa, confirmada, vista } from "./apiFalsa.ts";

const pedido = { sesionId: "s1", sabotajes: [], defensas: true, prueba: false };
const dobleClic = { ...pedido, sabotajes: ["DOBLE_CLIC" as const] };

describe("enviar la reserva", () => {
  it("sin doble clic manda un POST", async () => {
    const api = apiFalsa();

    await expect(enviarReserva(api, "clave", pedido)).resolves.toBe("r1");

    expect(api.reservar).toHaveBeenCalledExactlyOnceWith("clave", pedido);
  });

  it("con DOBLE_CLIC manda dos POST a la vez con la misma clave", async () => {
    const api = apiFalsa();
    const responder: (() => void)[] = [];
    api.reservar.mockImplementation(
      () => new Promise((listo) => responder.push(() => listo({ reservaId: "r1" }))),
    );

    const enviando = enviarReserva(api, "clave", dobleClic);

    // Los dos salieron antes de que respondiera el primero.
    expect(api.reservar.mock.calls).toEqual([
      ["clave", dobleClic],
      ["clave", dobleClic],
    ]);
    responder.forEach((r) => r());
    await expect(enviando).resolves.toBe("r1");
  });

  it("con DOBLE_CLIC basta con que responda uno", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValueOnce(new ErrorApi(503));

    await expect(enviarReserva(api, "clave", dobleClic)).resolves.toBe("r1");
  });

  it("si fallan los dos, lanza el error", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));

    await expect(enviarReserva(api, "clave", dobleClic)).rejects.toMatchObject({
      codigo: "LIMITE_SESION",
    });
  });
});

describe("cuándo se deja de consultar", () => {
  it.each([
    ["sin reporte", vista(), false],
    ["confirmada con el aviso enviado", confirmada(), true],
    ["con el aviso en espera", confirmada({ pasos: { aviso: "EN_ESPERA" } }), true],
    ["con el aviso recién encendido", confirmada({ pasos: { aviso: "PENDIENTE" } }), false],
    ["con el aviso perdido", confirmada({ pasos: { aviso: "FALLIDO" } }), true],
    ["cancelada, con el aviso sin salir", vista({ reporte: { estado: "CANCELADA" } }), true],
  ])("%s", (_caso, v, esperado) => {
    expect(terminada(v)).toBe(esperado);
  });
});

const estados = (v: ReturnType<typeof vista> | null, enviando = false) =>
  recorrido(v, enviando).map((p) => p.estado);

describe("recorrido", () => {
  it("sin reserva, los cuatro pendientes", () => {
    expect(estados(null)).toEqual(["pend", "pend", "pend", "pend"]);
  });

  it("enviando, el cupo en curso", () => {
    expect(estados(null, true)).toEqual(["curso", "pend", "pend", "pend"]);
  });

  it("el primer paso pendiente está en curso, con su intento desde el segundo", () => {
    const v = vista({ pasos: { cupo: "HECHO" } });
    v.reserva.pasos.cobro.intentos = 2;

    expect(recorrido(v, false)[1]).toEqual({ paso: "cobro", estado: "curso", intento: 2 });
    expect(estados(v)).toEqual(["ok", "curso", "pend", "pend"]);
  });

  it.each(["COMPENSANDO", "CANCELADA"] as const)("en %s no hay paso en curso", (estado) => {
    const v = vista({ estado, pasos: { cupo: "COMPENSADO", cobro: "FALLIDO" } });

    expect(estados(v)).toEqual(["deshecho", "mal", "pend", "pend"]);
  });

  it("el aviso en espera", () => {
    expect(estados(confirmada({ pasos: { cupo: "HECHO", aviso: "EN_ESPERA" } }))[3]).toBe("espera");
  });
});

describe("comprobantes", () => {
  const marcas = (v: ReturnType<typeof vista>) => comprobantes(v).map((c) => c.marca);

  it("el primero cobrado y desde el segundo de más", () => {
    expect(marcas(vista({ cobros: ["CAPTURADO", "CAPTURADO"] }))).toEqual(["cobrado", "deMas"]);
  });

  it("cancelada, lo capturado queda sin devolver", () => {
    const v = vista({ estado: "CANCELADA", cobros: ["CAPTURADO", "CAPTURADO"] });

    expect(marcas(v)).toEqual(["sinDevolver", "sinDevolver"]);
  });

  it("lo reembolsado, devuelto; lo anulado no se muestra", () => {
    expect(comprobantes(vista({ cobros: ["ANULADO", "REEMBOLSADO"] }))).toMatchObject([
      { numero: 1, marca: "devuelto", monto: 85 },
    ]);
  });

  it("van ordenados por fecha", () => {
    const v = vista({ cobros: ["CAPTURADO", "CAPTURADO"] });
    v.cobros[0]!.fecha = "2026-12-30T12:00:09.000Z";

    expect(comprobantes(v).map((c) => c.fecha)).toEqual([v.cobros[1]!.fecha, v.cobros[0]!.fecha]);
  });
});

describe("comparación", () => {
  const perdida = vista({
    estado: "CANCELADA",
    sabotajes: ["COBRO_CAE", "DOBLE_CLIC"],
    defensas: false,
    pasos: { cobro: "FALLIDO" },
    reporte: { estado: "CANCELADA", cobrosHechos: 3 },
  });
  const cancelada = vista({
    estado: "CANCELADA",
    sabotajes: ["DOBLE_CLIC", "COBRO_CAE"],
    reporte: { estado: "CANCELADA", cobrosReembolsados: 1 },
  });

  it("resume cada reserva", () => {
    expect(resultadoDe(perdida)).toMatchObject({
      cobros: 3,
      devueltos: 0,
      reserva: "perdida",
      aviso: "no",
    });
    expect(resultadoDe(cancelada)).toMatchObject({ reserva: "cancelada" });
    expect(resultadoDe(confirmada())).toMatchObject({ reserva: "confirmada", aviso: "ok" });
  });

  it("sale con los mismos sabotajes, en cualquier orden", () => {
    const sin = resultadoDe(perdida);
    const con = resultadoDe(cancelada);

    expect(comparables({ sin, con })).toEqual([sin, con]);
  });

  it("no sale con sabotajes distintos, sin sabotajes o con un solo lado", () => {
    const sin = resultadoDe(perdida);

    expect(comparables({ sin, con: resultadoDe(confirmada()) })).toBeNull();
    expect(comparables({ sin: resultadoDe(confirmada()), con: resultadoDe(confirmada()) })).toBe(
      null,
    );
    expect(comparables({ sin })).toBeNull();
  });
});

describe("abrir la sesión", () => {
  const almacen = (inicial?: string) => {
    const datos = new Map(inicial ? [["sesionId", inicial]] : []);
    const real: Almacen = {
      getItem: (k) => datos.get(k) ?? null,
      setItem: (k, v) => void datos.set(k, v),
    };
    return { datos, abrir: () => real };
  };
  const sinEspera = vi.fn(async () => {});

  it("reutiliza la guardada", async () => {
    const api = apiFalsa();

    const sesion = await abrirSesion(api, almacen("vieja").abrir, sinEspera);

    expect(sesion).toEqual({ sesionId: "vieja", cuposDisponibles: 9 });
    expect(api.crearSesion).not.toHaveBeenCalled();
  });

  it("si la guardada da 404, crea otra y la guarda", async () => {
    const api = apiFalsa();
    api.leerSesion.mockRejectedValue(new ErrorApi(404, "SESION_NO_EXISTE"));
    const guardado = almacen("vieja");

    await abrirSesion(api, guardado.abrir, sinEspera);

    expect(guardado.datos.get("sesionId")).toBe("s1");
  });

  it("con tres fallos seguidos da null", async () => {
    const api = apiFalsa();
    api.crearSesion.mockRejectedValue(new ErrorApi());
    const esperar = vi.fn(async () => {});

    await expect(abrirSesion(api, almacen().abrir, esperar)).resolves.toBeNull();

    expect(api.crearSesion).toHaveBeenCalledTimes(3);
    expect(esperar.mock.calls).toEqual([[2000], [2000]]);
  });

  it("si la tercera responde, sigue", async () => {
    const api = apiFalsa();
    api.crearSesion.mockRejectedValueOnce(new ErrorApi(503)).mockRejectedValueOnce(new ErrorApi());

    await expect(abrirSesion(api, almacen().abrir, sinEspera)).resolves.toMatchObject({
      sesionId: "s1",
    });
  });

  it("funciona aunque el navegador no deje guardar", async () => {
    const api = apiFalsa();

    const sesion = await abrirSesion(
      api,
      () => {
        throw new Error("SecurityError");
      },
      sinEspera,
    );

    expect(sesion).toMatchObject({ sesionId: "s1" });
  });
});

describe("idioma", () => {
  it.each([
    [null, null, "en"],
    ["es", "en", "es"],
    [null, "es", "es"],
    ["fr", null, "en"],
  ])("parámetro %s y guardado %s: %s", (parametro, guardado, idioma) => {
    expect(elegirIdioma(parametro, guardado)).toBe(idioma);
  });
});

describe("respuestas lentas y avisos recién encendidos", () => {
  it("con DOBLE_CLIC no espera al POST lento si el otro ya respondió", async () => {
    const api = apiFalsa();
    api.reservar.mockReturnValueOnce(new Promise(() => {}));

    await expect(enviarReserva(api, "clave", dobleClic)).resolves.toBe("r1");
  });

  it("confirmada con el aviso recién encendido cuenta como en espera", () => {
    expect(resultadoDe(confirmada({ pasos: { aviso: "PENDIENTE" } })).aviso).toBe("espera");
  });
});
