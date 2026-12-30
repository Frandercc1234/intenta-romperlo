// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorApi } from "../src/api/cliente.ts";
import { App } from "../src/App.tsx";
import { apiFalsa, confirmada } from "./apiFalsa.ts";

type ApiFalsa = ReturnType<typeof apiFalsa>;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const texto = () => document.body.textContent!;
const marcado = (nombre: RegExp) =>
  screen.getByRole("switch", { name: nombre }).getAttribute("aria-checked");
const pulsar = async (nombre: string | RegExp, rol = "button") => {
  fireEvent.click(screen.getByRole(rol, { name: nombre }));
  await pasar(0);
};

async function abrir(busqueda: string, api: ApiFalsa = apiFalsa()) {
  history.replaceState(null, "", busqueda);
  render(
    <StrictMode>
      <App api={api} />
    </StrictMode>,
  );
  await pasar(0);
  return api;
}

const LISTO = "El ataque está listo. Pulsa Reservar y atacar.";

describe("el enlace con el ataque preparado", () => {
  it("prepara el panel y lo dice", async () => {
    await abrir("/?ataque=cobro&defensas=no&lang=es");

    expect(marcado(/Tumbar/)).toBe("true");
    expect(marcado(/Doble clic/)).toBe("false");
    expect(marcado(/Apagar/)).toBe("false");
    expect(marcado(/Quitar defensas/)).toBe("true");
    expect(texto()).toContain(LISTO);
  });

  it("en inglés también", async () => {
    await abrir("/?ataque=cobro");

    expect(texto()).toContain("The attack is ready. Press Book and attack.");
  });

  it.each([
    "/?ataque=cobro&defensas=no&lang=es",
    "/?ataque=doble,cobro,avisos&lang=es&prueba=1",
    "/?defensas=no&lang=es",
    "/?ataque=fuego&ataque=&lang=es",
  ])("NUNCA manda una reserva al cargar: %s", async (busqueda) => {
    const api = await abrir(busqueda);

    await pasar(120_000);

    expect(api.reservar).not.toHaveBeenCalled();
    expect(api.verReserva).not.toHaveBeenCalled();
    expect(api.encenderAvisos).not.toHaveBeenCalled();
  });

  it("al pulsar reserva lo que trae el enlace", async () => {
    const api = await abrir("/?ataque=cobro&defensas=no&lang=es&prueba=1");

    await pulsar("Reservar y atacar");

    expect(api.reservar).toHaveBeenCalledTimes(1);
    expect(api.reservar.mock.calls[0]![1]).toMatchObject({
      sabotajes: ["COBRO_CAE"],
      defensas: false,
      prueba: true,
    });
  });

  it("con valores desconocidos queda la elección inicial y la frase de siempre", async () => {
    await abrir("/?ataque=fuego&defensas=quizas&lang=es");

    expect(marcado(/Doble clic/)).toBe("true");
    expect(marcado(/Quitar defensas/)).toBe("false");
    expect(texto()).toContain("Elige un sabotaje y reserva.");
    expect(texto()).not.toContain(LISTO);
  });

  it("si se apagan todos los sabotajes ya no dice que el ataque está listo", async () => {
    await abrir("/?ataque=cobro&lang=es");

    await pulsar(/Tumbar/, "switch");

    expect(texto()).not.toContain(LISTO);
  });

  it("sin cupos no invita a pulsar un botón bloqueado", async () => {
    const api = apiFalsa();
    api.crearSesion.mockResolvedValue({ sesionId: "s1", cuposDisponibles: 0 });

    await abrir("/?ataque=cobro&lang=es", api);

    expect(texto()).not.toContain(LISTO);
  });

  it("con un error a la vista ya no dice que está listo", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi());
    await abrir("/?ataque=cobro&lang=es", api);

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("No pude conectar.");
    expect(texto()).not.toContain(LISTO);
  });

  it("al cambiar de idioma conserva lo preparado", async () => {
    await abrir("/?ataque=cobro&defensas=no&lang=es");

    await pulsar("EN");

    expect(texto()).toContain("The attack is ready.");
    expect(location.search).toContain("ataque=cobro");
  });
});

const autor = () => document.querySelector(".autor");
const terminar = () => {
  const api = apiFalsa();
  api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["DOBLE_CLIC"] }));
  return api;
};

describe("quién lo hizo", () => {
  it("no aparece antes del primer reporte", async () => {
    await abrir("/?lang=es");

    expect(autor()).toBeNull();
  });

  it("aparece con el reporte, debajo, sin botones, y se queda en los ataques siguientes", async () => {
    const api = await abrir("/?lang=es", terminar());

    await pulsar("Reservar y atacar");

    expect(autor()!.textContent).toContain(
      "Lo construyó Frander Centeno, desarrollador full stack en Costa Rica. Abierto a ofertas.",
    );
    expect(document.querySelector(".reporte")!.nextElementSibling).toBe(autor());
    expect(within(autor() as HTMLElement).queryByRole("button")).toBeNull();

    api.verReserva.mockReturnValue(new Promise(() => {}));
    await pulsar("Ver qué pasa sin defensas");

    expect(document.querySelector(".reporte")).toBeNull();
    expect(autor()).not.toBeNull();
  });

  it("sigue ahí si el siguiente ataque cae en la pausa", async () => {
    const api = await abrir("/?lang=es", terminar());
    await pulsar("Reservar y atacar");
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_DIARIO"));

    await pulsar("Ver qué pasa sin defensas");

    expect(texto()).toContain("La demo está en pausa por hoy");
    expect(autor()).not.toBeNull();
  });

  it("en pausa sin ningún reporte no aparece", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_DIARIO"));
    await abrir("/?lang=es", api);

    await pulsar("Reservar y atacar");

    expect(autor()).toBeNull();
  });

  it("sigue ahí al cambiar de idioma y al empezar de cero", async () => {
    const api = await abrir("/?lang=es", terminar());
    await pulsar("Reservar y atacar");
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));
    await pulsar("Ver qué pasa sin defensas");

    await pulsar("Empezar de cero");
    await pulsar("EN");

    expect(autor()!.textContent).toContain("Built by Frander Centeno");
  });

  it.each([
    ["es", "Ver mi CV", "ES"],
    ["en", "See my CV", "EN"],
  ])("en %s enlaza el CV de ese idioma y LinkedIn", async (lang, nombre, archivo) => {
    await abrir(`/?lang=${lang}`, terminar());
    await pulsar(lang === "es" ? "Reservar y atacar" : "Book and attack");
    const en = within(autor() as HTMLElement);

    expect(en.getByRole("link", { name: new RegExp(nombre) }).getAttribute("href")).toBe(
      `https://frandercenteno.vercel.app/cv/CV_Frander_Centeno_${archivo}.pdf`,
    );
    expect(en.getByRole("link", { name: /LinkedIn/ }).getAttribute("href")).toBe(
      "https://www.linkedin.com/in/frander-centeno-6a1982323/",
    );
  });
});

const BASE = "https://github.com/Frandercc1234/intenta-romperlo/blob/main/";

describe("enlaces al código", () => {
  it("cada defensa lleva su código y su prueba, y los seis archivos existen", async () => {
    await abrir("/?lang=es");

    const rutas = screen
      .getAllByRole("link", { name: /Ver (el código|la prueba)/ })
      .map((a) => a.getAttribute("href")!.replace(BASE, ""));

    const titulos = screen
      .getAllByRole("link", { name: /Ver el código/ })
      .map((a) => document.getElementById(a.getAttribute("aria-describedby")!)!.textContent);
    expect(titulos).toEqual([
      "Una clave por compra",
      "Deshacer lo que quedó a medias",
      "Nada se pierde en el camino",
    ]);
    expect(rutas).toEqual([
      "backend/src/proveedor/proveedor.ts",
      "backend/pruebas/integracion/proveedor.test.ts",
      "backend/src/worker/compensar.ts",
      "backend/pruebas/integracion/worker.test.ts",
      "backend/src/vigilante/rescatar.ts",
      "backend/pruebas/integracion/simulacion.test.ts",
    ]);
    for (const ruta of rutas) {
      expect(existsSync(join(import.meta.dirname, "../..", ruta)), ruta).toBe(true);
    }
  });
});

describe("enlaces externos", () => {
  it.each([
    ["es", "Reservar y atacar", "(se abre en otra pestaña)"],
    ["en", "Book and attack", "(opens in a new tab)"],
  ])("en %s abren otra pestaña y el lector lo anuncia", async (lang, atacar, aviso) => {
    await abrir(`/?lang=${lang}`, terminar());
    await pulsar(atacar);

    const enlaces = screen.getAllByRole("link");

    // 2 de Autor, 6 al código y 3 del pie.
    expect(enlaces).toHaveLength(11);
    for (const a of enlaces) {
      expect(a.getAttribute("target"), a.textContent!).toBe("_blank");
      expect(a.getAttribute("rel")).toContain("noopener");
      expect(a.textContent).toContain(aviso);
    }
  });
});
