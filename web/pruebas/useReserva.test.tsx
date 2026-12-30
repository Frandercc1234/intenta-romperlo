// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../src/api/cliente.ts";
import { useReserva } from "../src/hooks/useReserva.ts";
import { apiFalsa, confirmada, vista } from "./apiFalsa.ts";

type ApiFalsa = ReturnType<typeof apiFalsa>;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  ocultar(false);
});

function montar(api: ApiFalsa, { prueba = false } = {}) {
  const renovarSesion = vi.fn(async () => "s2");
  const { result } = renderHook(() => useReserva({ api, sesionId: "s1", renovarSesion, prueba }));
  return { demo: result, renovarSesion };
}

const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const hacer = (accion: () => void) =>
  act(async () => {
    accion();
    await vi.advanceTimersByTimeAsync(0);
  });

function ocultar(oculta: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => oculta });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

const claves = (api: ApiFalsa) => api.reservar.mock.calls.map(([clave]) => clave);

describe("reservar", () => {
  it("cada reserva nueva usa otra clave, y el pedido lleva lo elegido", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada());
    const { demo } = montar(api, { prueba: true });

    await hacer(() => demo.current.reservar(["COBRO_CAE"], false));
    await hacer(() => demo.current.reservar(["COBRO_CAE"], false));

    expect(new Set(claves(api)).size).toBe(2);
    expect(api.reservar.mock.calls[0]![1]).toEqual({
      sesionId: "s1",
      sabotajes: ["COBRO_CAE"],
      defensas: false,
      prueba: true,
    });
  });

  it("tras un error de red, reintentar repite con la misma clave", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValueOnce(new ErrorApi());
    const { demo } = montar(api);

    await hacer(() => demo.current.reservar([], true));
    expect(demo.current.problema).toBe("red");
    expect(demo.current.ocupado).toBe(false);
    await hacer(() => demo.current.reintentar());

    expect(claves(api)[1]).toBe(claves(api)[0]);
    expect(demo.current.problema).toBeNull();
  });

  it("dos pulsaciones seguidas mandan una sola reserva", async () => {
    const api = apiFalsa();
    const { demo } = montar(api);

    await hacer(() => {
      demo.current.reservar([], true);
      demo.current.reservar([], true);
    });

    expect(api.reservar).toHaveBeenCalledTimes(1);
  });

  it("si la sesión venció, crea otra y repite con la misma clave", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValueOnce(new ErrorApi(404, "SESION_NO_EXISTE"));
    const { demo, renovarSesion } = montar(api);

    await hacer(() => demo.current.reservar([], true));

    expect(renovarSesion).toHaveBeenCalledOnce();
    expect(claves(api)[1]).toBe(claves(api)[0]);
    expect(api.reservar.mock.calls[1]![1].sesionId).toBe("s2");
  });

  it.each([
    [new ErrorApi(429, "LIMITE_SESION"), "limite"],
    [new ErrorApi(429, "LIMITE_DIARIO"), "pausa"],
    [new ErrorApi(429), "red"],
  ])("%s deja el problema %s", async (error, problema) => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(error);
    const { demo } = montar(api);

    await hacer(() => demo.current.reservar([], true));

    expect(demo.current.problema).toBe(problema);
  });
});

describe("consultar", () => {
  it("cada segundo hasta tener el reporte", async () => {
    const api = apiFalsa();
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));
    await pasar(2000);
    expect(api.verReserva).toHaveBeenCalledTimes(3);
    expect(demo.current.ocupado).toBe(true);

    api.verReserva.mockResolvedValue(confirmada());
    await pasar(1000);
    await pasar(5000);

    expect(api.verReserva).toHaveBeenCalledTimes(4);
    expect(demo.current.fase).toBe("terminada");
    expect(demo.current.ocupado).toBe(false);
  });

  it("para con la pestaña oculta y sigue al volver", async () => {
    const api = apiFalsa();
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));

    ocultar(true);
    await pasar(10_000);
    expect(api.verReserva).toHaveBeenCalledTimes(1);

    ocultar(false);
    await pasar(1000);
    expect(api.verReserva).toHaveBeenCalledTimes(3);
  });

  it("para a los 60 s y se puede volver a consultar", async () => {
    const api = apiFalsa();
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));

    await pasar(60_000);
    const consultas = api.verReserva.mock.calls.length;
    await pasar(10_000);

    expect(consultas).toBeLessThanOrEqual(61);
    expect(api.verReserva).toHaveBeenCalledTimes(consultas);
    expect(demo.current.problema).toBe("lento");
    expect(demo.current.ocupado).toBe(false);

    await hacer(() => demo.current.seguirConsultando());
    expect(api.verReserva).toHaveBeenCalledTimes(consultas + 1);
    expect(demo.current.problema).toBeNull();
  });

  it.each([
    ["un 429 sin código", new ErrorApi(429)],
    ["un 503", new ErrorApi(503, "NO_DISPONIBLE")],
    ["un error de red", new ErrorApi()],
  ])("con %s espera 2 s y sigue sin mostrar error", async (_caso, error) => {
    const api = apiFalsa();
    api.verReserva.mockRejectedValueOnce(error);
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));

    await pasar(1999);
    expect(api.verReserva).toHaveBeenCalledTimes(1);
    await pasar(1);

    expect(api.verReserva).toHaveBeenCalledTimes(2);
    expect(demo.current.problema).toBeNull();
  });
});

describe("repetir y comparar", () => {
  it("repetir conserva los sabotajes y cambia las defensas", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["COBRO_CAE"], defensas: false }));
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar(["COBRO_CAE", "DOBLE_CLIC"], false));

    await hacer(() => demo.current.repetir(true));

    expect(api.reservar.mock.calls.at(-1)![1]).toMatchObject({
      sabotajes: ["COBRO_CAE", "DOBLE_CLIC"],
      defensas: true,
    });
    expect(claves(api).at(-1)).not.toBe(claves(api)[0]);
  });

  it("guarda el último resultado con y sin defensas", async () => {
    const api = apiFalsa();
    api.verReserva
      .mockResolvedValueOnce(confirmada({ sabotajes: ["DOBLE_CLIC"], defensas: false }))
      .mockResolvedValue(confirmada({ sabotajes: ["DOBLE_CLIC"] }));
    const { demo } = montar(api);

    await hacer(() => demo.current.reservar(["DOBLE_CLIC"], false));
    await hacer(() => demo.current.repetir(true));

    expect(demo.current.resultados.sin).toMatchObject({ reserva: "confirmada" });
    expect(demo.current.resultados.con).toMatchObject({ reserva: "confirmada" });
  });
});

describe("encender avisos", () => {
  const enEspera = () => confirmada({ pasos: { aviso: "EN_ESPERA" } });

  async function conAvisoEnEspera() {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(enEspera());
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar(["AVISOS_APAGADOS"], true));
    return { api, demo };
  }

  it("deja el reporte a la vista y consulta hasta que el aviso sale", async () => {
    const { api, demo } = await conAvisoEnEspera();
    api.verReserva.mockResolvedValue(confirmada({ pasos: { aviso: "PENDIENTE" } }));

    await hacer(() => demo.current.encenderAvisos());
    expect(api.encenderAvisos).toHaveBeenCalledExactlyOnceWith("r1");
    expect(demo.current.vista!.reporte).not.toBeNull();
    expect(demo.current.ocupado).toBe(false);

    api.verReserva.mockResolvedValue(confirmada());
    await pasar(1000);
    const consultas = api.verReserva.mock.calls.length;
    await pasar(5000);

    expect(api.verReserva).toHaveBeenCalledTimes(consultas);
    expect(demo.current.vista!.reserva.pasos.aviso.estado).toBe("HECHO");
  });

  it("si falla, se puede repetir", async () => {
    const { api, demo } = await conAvisoEnEspera();
    api.encenderAvisos.mockRejectedValueOnce(new ErrorApi(503, "NO_DISPONIBLE"));

    await hacer(() => demo.current.encenderAvisos());
    expect(demo.current.avisoFallo).toBe(true);

    api.verReserva.mockResolvedValue(confirmada());
    await hacer(() => demo.current.encenderAvisos());

    expect(demo.current.avisoFallo).toBe(false);
    expect(api.encenderAvisos).toHaveBeenCalledTimes(2);
  });
});

describe("limpiar", () => {
  it("vuelve al estado vacío", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(vista());
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));

    await hacer(() => demo.current.limpiar());
    await pasar(5000);

    expect(demo.current.vista).toBeNull();
    expect(demo.current.fase).toBe("libre");
  });
});

describe("respuestas que llegan tarde", () => {
  it("limpiar durante un envío deja la pantalla vacía", async () => {
    const api = apiFalsa();
    let responder = () => {};
    api.reservar.mockReturnValue(
      new Promise((listo) => {
        responder = () => listo({ reservaId: "r1" });
      }),
    );
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));
    await hacer(() => demo.current.limpiar());

    await hacer(() => responder());

    expect(demo.current.fase).toBe("libre");
    expect(api.verReserva).not.toHaveBeenCalled();
  });

  it("limpiar mientras se encienden los avisos no revive la reserva", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ pasos: { aviso: "EN_ESPERA" } }));
    let responder = () => {};
    api.encenderAvisos.mockReturnValue(
      new Promise((listo) => {
        responder = () => listo();
      }),
    );
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));
    await hacer(() => demo.current.encenderAvisos());
    await hacer(() => demo.current.limpiar());

    await hacer(() => responder());

    expect(demo.current.fase).toBe("libre");
  });

  it("si otro ya encendió los avisos (409), se consulta igual", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ pasos: { aviso: "EN_ESPERA" } }));
    api.encenderAvisos.mockRejectedValue(new ErrorApi(409, "AVISO_NO_PENDIENTE"));
    const { demo } = montar(api);
    await hacer(() => demo.current.reservar([], true));
    const consultas = api.verReserva.mock.calls.length;

    await hacer(() => demo.current.encenderAvisos());

    expect(demo.current.avisoFallo).toBe(false);
    expect(api.verReserva.mock.calls.length).toBeGreaterThan(consultas);
  });
});
