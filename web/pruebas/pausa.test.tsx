// @vitest-environment jsdom
/** La API se apaga con la web ya abierta. No es lo mismo que un corte de internet del visitante. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import { ErrorApi } from "../src/api/cliente.ts";
import { apiFalsa, confirmada, vista } from "./apiFalsa.ts";

type ApiFalsa = ReturnType<typeof apiFalsa>;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/?lang=es");
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const pulsar = async (nombre: string) => {
  fireEvent.click(screen.getByRole("button", { name: nombre }));
  await pasar(0);
};
const texto = () => document.body.textContent!;
const titulo = () => screen.queryByRole("heading", { name: "La demo está en pausa" });
const PAUSADA = "La demo se pausó. Arriba está lo último que se leyó de tu reserva.";
const SIN_LEER = "La demo se pausó. Tu reserva se envió, pero no se alcanzó a leer su estado.";

async function abrir(api: ApiFalsa) {
  render(<App api={api} />);
  await pasar(0);
}

/** Como se ve desde el navegador: ninguna petición trae respuesta, pero el servidor contesta. */
function apagar(api: ApiFalsa) {
  const sinRespuesta = new ErrorApi();
  api.crearSesion.mockRejectedValue(sinRespuesta);
  api.leerSesion.mockRejectedValue(sinRespuesta);
  api.reservar.mockRejectedValue(sinRespuesta);
  api.verReserva.mockRejectedValue(sinRespuesta);
  api.encenderAvisos.mockRejectedValue(sinRespuesta);
}
function cortarInternet(api: ApiFalsa) {
  apagar(api);
  api.alcanzable.mockResolvedValue(false);
}

describe("al reservar", () => {
  it("con la API apagada pasa a la pausa, y el foco va al título", async () => {
    const api = apiFalsa();
    await abrir(api);
    apagar(api);

    await pulsar("Reservar y atacar");
    await pasar(5000);

    expect(titulo()).not.toBeNull();
    expect(document.activeElement).toBe(titulo());
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("sin internet dice que no pudo conectar", async () => {
    const api = apiFalsa();
    await abrir(api);
    cortarInternet(api);

    await pulsar("Reservar y atacar");
    await pasar(10_000);

    expect(texto()).toContain("No pude conectar. Intenta de nuevo.");
    expect(titulo()).toBeNull();
  });

  it("un fallo pasajero sin respuesta no es la pausa", async () => {
    const api = apiFalsa();
    await abrir(api);
    api.reservar.mockRejectedValue(new ErrorApi());
    api.leerSesion.mockRejectedValueOnce(new ErrorApi());

    await pulsar("Reservar y atacar");
    await pasar(10_000);

    expect(texto()).toContain("No pude conectar. Intenta de nuevo.");
    expect(titulo()).toBeNull();
  });

  it("una respuesta con error no es la pausa ni se sondea", async () => {
    const api = apiFalsa();
    await abrir(api);
    api.reservar.mockRejectedValue(new ErrorApi(503));

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("No pude conectar. Intenta de nuevo.");
    expect(api.alcanzable).not.toHaveBeenCalled();
  });
});

describe("con una reserva en curso", () => {
  async function seguir(api: ApiFalsa) {
    api.verReserva.mockResolvedValue(
      vista({ pasos: { cupo: "HECHO" }, eventos: ["CUPO_APARTADO"], cobros: ["CAPTURADO"] }),
    );
    await abrir(api);
    await pulsar("Reservar y atacar");
  }

  it("si la API se apaga, deja el último estado leído y explica la pausa", async () => {
    const api = apiFalsa();
    await seguir(api);
    apagar(api);

    await pasar(10_000);

    expect(texto()).toContain(PAUSADA);
    expect(texto()).toContain("Cupo apartado.");
    expect(texto()).toContain("Cobrado");
    expect(texto()).toContain("Hecho");
    // Ya no se está consultando: ningún paso se muestra en curso.
    expect(texto()).not.toContain("En curso");
    const boton = screen.getByRole("button", { name: "Reservar y atacar" });
    expect(boton.getAttribute("aria-disabled")).toBe("true");
    const lecturas = api.verReserva.mock.calls.length;
    await pasar(60_000);
    expect(api.verReserva.mock.calls.length).toBe(lecturas);
    expect(texto()).not.toContain("Está tardando más de lo normal.");
  });

  it("apagada antes de la primera lectura, no inventa nada", async () => {
    const api = apiFalsa();
    await abrir(api);
    const sinRespuesta = new ErrorApi();
    api.verReserva.mockRejectedValue(sinRespuesta);
    api.leerSesion.mockRejectedValue(sinRespuesta);

    await pulsar("Reservar y atacar");
    await pasar(10_000);

    expect(texto()).toContain(SIN_LEER);
    expect(texto()).not.toContain(PAUSADA);
    expect(texto()).not.toContain("En curso");
    expect(texto()).not.toContain("Elige un sabotaje y reserva.");
  });

  it("sin internet sigue esperando, y al volver llega el reporte", async () => {
    const api = apiFalsa();
    await seguir(api);
    cortarInternet(api);
    await pasar(10_000);

    expect(texto()).not.toContain(PAUSADA);
    expect(titulo()).toBeNull();
    api.verReserva.mockResolvedValue(confirmada());
    await pasar(3000);

    expect(texto()).toContain("La reserva llegó completa, con un solo cobro.");
  });

  it("volver a consultar sigue la misma reserva si la API volvió", async () => {
    const api = apiFalsa();
    await seguir(api);
    apagar(api);
    await pasar(10_000);
    api.verReserva.mockResolvedValue(confirmada());

    await pulsar("Volver a consultar");

    expect(texto()).toContain("La reserva llegó completa, con un solo cobro.");
    expect(texto()).not.toContain(PAUSADA);
  });

  it("al encender los avisos con la API apagada, explica la pausa", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(
      confirmada({
        sabotajes: ["AVISOS_APAGADOS"],
        pasos: { cupo: "HECHO", cobro: "HECHO", guia: "HECHO", aviso: "EN_ESPERA" },
        reporte: { avisoEnviado: false },
      }),
    );
    await abrir(api);
    await pulsar("Reservar y atacar");
    apagar(api);

    await pulsar("Encender avisos");
    await pasar(10_000);

    expect(texto()).toContain(PAUSADA);
    expect(texto()).toContain("La reserva está firme.");
  });
});

it("al empezar de cero con la API apagada pasa a la pausa", async () => {
  const api = apiFalsa();
  api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));
  await abrir(api);
  await pulsar("Reservar y atacar");
  apagar(api);

  await pulsar("Empezar de cero");
  await pasar(10_000);

  expect(titulo()).not.toBeNull();
});

it.each([
  ["es", "La demo está en pausa", /por hoy/],
  ["en", "The demo is paused", /for today/],
])("el título de la pausa vale para los dos límites (%s)", async (lang, nombre, sobra) => {
  history.replaceState(null, "", `/?lang=${lang}`);
  const api = apiFalsa();
  api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_DIARIO"));
  await abrir(api);

  await pulsar(lang === "es" ? "Reservar y atacar" : "Book and attack");

  expect(screen.getByRole("heading", { name: nombre })).not.toBeNull();
  expect(texto()).not.toMatch(sobra);
});

describe("el video de respaldo", () => {
  const video = () => document.querySelector("video");

  it("en la carga normal no está en la página", async () => {
    await abrir(apiFalsa());
    expect(video()).toBeNull();
  });

  it("en la pausa tiene portada, controles y texto alternativo, y no se descarga solo", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_DIARIO"));
    await abrir(api);

    await pulsar("Reservar y atacar");

    // El navegador usa la primera que sabe reproducir: WebM pesa menos y MP4 cubre el resto.
    const fuentes = [...video()!.querySelectorAll("source")].map((f) => [
      f.getAttribute("src"),
      f.getAttribute("type"),
    ]);
    expect(fuentes).toEqual([
      ["/demo.webm", "video/webm"],
      ["/demo.mp4", "video/mp4"],
    ]);
    expect(video()!.getAttribute("poster")).toBe("/demo.jpg");
    expect(video()!.getAttribute("preload")).toBe("none");
    expect(video()!.controls).toBe(true);
    expect(video()!.autoplay).toBe(false);
    expect(video()!.getAttribute("aria-label")).toContain("Video");
    const descripcion = document.getElementById(video()!.getAttribute("aria-describedby")!);
    expect(descripcion!.textContent).toContain("6 veces");
  });
});

describe("hallazgos de la revisión", () => {
  const enEspera = confirmada({
    sabotajes: ["AVISOS_APAGADOS"],
    pasos: { cupo: "HECHO", cobro: "HECHO", guia: "HECHO", aviso: "EN_ESPERA" },
    reporte: { avisoEnviado: false },
  });

  async function pausadaAlEncender(api: ApiFalsa) {
    api.verReserva.mockResolvedValue(enEspera);
    await abrir(api);
    await pulsar("Reservar y atacar");
    apagar(api);
    await pulsar("Encender avisos");
    await pasar(10_000);
    expect(texto()).toContain(PAUSADA);
  }

  it("tras pausarse al encender avisos, volver a consultar sí consulta", async () => {
    const api = apiFalsa();
    await pausadaAlEncender(api);
    const antes = api.verReserva.mock.calls.length;

    await pulsar("Volver a consultar");
    await pasar(10_000);

    expect(api.verReserva.mock.calls.length).toBeGreaterThan(antes);
    expect(texto()).toContain(PAUSADA);
  });

  it("si al encender de nuevo hay una respuesta de error, ya no dice que está en pausa", async () => {
    const api = apiFalsa();
    await pausadaAlEncender(api);
    api.verReserva.mockResolvedValue(enEspera);
    api.encenderAvisos.mockRejectedValue(new ErrorApi(503));

    await pulsar("Encender avisos");
    await pasar(2000);

    expect(texto()).not.toContain(PAUSADA);
  });

  it("desde «sin cupos», el foco llega al título de la pausa", async () => {
    const api = apiFalsa();
    api.crearSesion.mockResolvedValue({ sesionId: "s1", cuposDisponibles: 0 });
    await abrir(api);
    apagar(api);

    await pulsar("Empezar de cero");
    await pasar(10_000);

    expect(document.activeElement).toBe(titulo());
  });

  it("sin defensas y en pausa no dice que está contando el daño", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(
      vista({ defensas: false, estado: "CANCELADA", eventos: ["RESERVA_ABANDONADA"] }),
    );
    await abrir(api);
    await pulsar("Reservar y atacar");
    expect(texto()).toContain("Contando el daño.");
    apagar(api);

    await pasar(10_000);

    expect(texto()).toContain(PAUSADA);
    expect(texto()).not.toContain("Contando el daño.");
  });

  it("una red muy lenta, que agota el plazo, no es la pausa", async () => {
    const api = apiFalsa();
    await abrir(api);
    const agotada = new ErrorApi(undefined, undefined, true);
    api.reservar.mockRejectedValue(agotada);
    api.leerSesion.mockRejectedValue(agotada);

    await pulsar("Reservar y atacar");
    await pasar(10_000);

    expect(texto()).toContain("No pude conectar. Intenta de nuevo.");
    expect(titulo()).toBeNull();
  });
});
