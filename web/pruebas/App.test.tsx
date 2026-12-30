// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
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
const pulsar = async (nombre: string | RegExp, rol = "button") => {
  const elemento = screen.getByRole(rol, { name: nombre });
  elemento.focus();
  fireEvent.click(elemento);
  await pasar(0);
  return elemento;
};
const texto = () => document.body.textContent!;

async function abrir(api: ApiFalsa) {
  render(<App api={api} />);
  await pasar(0);
}

const interruptor = (nombre: RegExp) => screen.getByRole("switch", { name: nombre });
const marcado = (nombre: RegExp) => interruptor(nombre).getAttribute("aria-checked");

describe("al cargar", () => {
  it("DOBLE_CLIC elegido, defensas puestas, y las cifras de la API", async () => {
    await abrir(apiFalsa());

    expect(marcado(/Doble clic/)).toBe("true");
    expect(marcado(/Tumbar/)).toBe("false");
    expect(marcado(/Quitar defensas/)).toBe("false");
    expect(texto()).toContain("2ataques en 3 reservas");
    expect(texto()).toContain("Quedan 10 de 10 cupos");
  });

  it("sin cifras de la API no inventa ninguna", async () => {
    const api = apiFalsa();
    api.contador.mockRejectedValue(new ErrorApi(503));

    await abrir(api);

    expect(texto()).toContain("–ataques");
  });

  it("con tres fallos de sesión muestra la pausa", async () => {
    const api = apiFalsa();
    api.crearSesion.mockRejectedValue(new ErrorApi());

    await abrir(api);
    await pasar(5000);

    expect(texto()).toContain("La demo está en pausa por hoy");
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

describe("una reserva", () => {
  it("muestra lo que devuelve la API, evento por evento", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(
      vista({ pasos: { cupo: "HECHO" }, eventos: ["RESERVA_CREADA", "CUPO_APARTADO"] }),
    );
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(api.reservar).toHaveBeenCalledTimes(2);
    expect(texto()).toContain("Cupo apartado.");
    expect(screen.getByRole("button", { name: "Reservando" })).toBeDefined();

    api.verReserva.mockResolvedValue(
      confirmada({ sabotajes: ["DOBLE_CLIC"], eventos: ["AVISO_ENVIADO"] }),
    );
    await pasar(1000);

    expect(texto()).toContain("La reserva llegó completa, con un solo cobro.");
    expect(screen.getByRole("button", { name: "Ver qué pasa sin defensas" })).toBeDefined();
  });

  it("con ?prueba=1 manda prueba: true", async () => {
    history.replaceState(null, "", "/?lang=es&prueba=1");
    const api = apiFalsa();
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(api.reservar.mock.calls[0]![1].prueba).toBe(true);
  });

  it("sin defensas, terminada y sin reporte, dice que cuenta el daño", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(
      vista({ estado: "CANCELADA", defensas: false, eventos: ["RESERVA_ABANDONADA"] }),
    );
    await abrir(api);
    await pulsar(/Quitar defensas/, "switch");

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("Contando el daño.");
  });

  it("un error de red se muestra y el botón reintenta con la misma clave", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi());
    await abrir(api);
    await pulsar("Reservar y atacar");
    expect(texto()).toContain("No pude conectar. Intenta de nuevo.");
    api.reservar.mockResolvedValue({ reservaId: "r1" });

    await pulsar("Intentar de nuevo");

    expect(new Set(api.reservar.mock.calls.map(([clave]) => clave)).size).toBe(1);
    expect(texto()).not.toContain("No pude conectar");
  });

  it("repetir con defensas cambia el interruptor y conserva los sabotajes", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["COBRO_CAE"], defensas: false }));
    await abrir(api);
    await pulsar(/Doble clic/, "switch");
    await pulsar(/Tumbar/, "switch");
    await pulsar(/Quitar defensas/, "switch");
    await pulsar("Reservar y atacar");
    expect(texto()).toContain("no suma al contador");

    await pulsar("Encender defensas y repetir");

    expect(marcado(/Quitar defensas/)).toBe("false");
    expect(api.reservar.mock.calls.at(-1)![1]).toMatchObject({
      sabotajes: ["COBRO_CAE"],
      defensas: true,
    });
  });
});

describe("el foco", () => {
  const enFoco = () => document.activeElement;

  it("no se pierde mientras la pantalla se actualiza cada segundo", async () => {
    const api = apiFalsa();
    api.verReserva.mockImplementation(async () => vista({ eventos: ["RESERVA_CREADA"] }));
    await abrir(api);

    const boton = await pulsar("Reservar y atacar");
    await pasar(3000);
    expect(enFoco()).toBe(boton);

    const llave = interruptor(/Tumbar/);
    llave.focus();
    await pasar(3000);
    expect(enFoco()).toBe(llave);
  });

  it("si el botón pulsado desaparece, pasa a algo cercano y no al inicio", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["DOBLE_CLIC"] }));
    await abrir(api);
    await pulsar("Reservar y atacar");

    await pulsar("Ver qué pasa sin defensas");

    expect(enFoco()).not.toBe(document.body);
  });

  it("al encender los avisos queda en el reporte", async () => {
    const api = apiFalsa();
    api.verReserva.mockResolvedValue(confirmada({ pasos: { aviso: "EN_ESPERA" } }));
    await abrir(api);
    await pulsar("Reservar y atacar");
    api.verReserva.mockResolvedValue(confirmada());

    await pulsar("Encender avisos");
    await pasar(2000);

    expect(screen.queryByRole("button", { name: "Encender avisos" })).toBeNull();
    expect(enFoco()).not.toBe(document.body);
  });
});

describe("idioma", () => {
  it("cambia los textos, el atributo lang y se guarda", async () => {
    await abrir(apiFalsa());

    await pulsar("EN");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Try to break it");
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem("idioma")).toBe("en");
    expect(location.search).toContain("lang=en");
  });
});

const terminar = (cambios: Parameters<typeof confirmada>[0] = {}) => {
  const api = apiFalsa();
  api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["DOBLE_CLIC"], ...cambios }));
  return api;
};
const boton = (nombre: string) => screen.getByRole("button", { name: nombre });
const bloqueado = (nombre: string) => boton(nombre).getAttribute("aria-disabled");

describe("el reporte", () => {
  it("cuenta los cobros del reporte, que son los cargos del proveedor", async () => {
    const api = terminar({ reporte: { cobrosHechos: 2 } });
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("Lo rompiste. Hubo 2 cobros.");
  });

  it("con el mismo ataque en los dos lados muestra la comparación", async () => {
    const api = terminar();
    api.verReserva.mockResolvedValueOnce(
      confirmada({ sabotajes: ["DOBLE_CLIC"], defensas: false }),
    );
    await abrir(api);
    await pulsar(/Quitar defensas/, "switch");
    await pulsar("Reservar y atacar");
    expect(screen.queryByRole("table")).toBeNull();

    await pulsar("Encender defensas y repetir");

    expect(screen.getByRole("table").textContent).toContain("El mismo ataque, dos resultados");
  });

  it("al terminar vuelve a pedir los cupos y las cifras", async () => {
    const api = terminar();
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("Quedan 9 de 10 cupos");
    expect(api.contador).toHaveBeenCalledTimes(2);
  });
});

describe("mientras llega la primera respuesta", () => {
  it("no vuelve a la pantalla vacía", async () => {
    const api = apiFalsa();
    api.verReserva.mockRejectedValue(new ErrorApi(429));
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(texto()).not.toContain("Elige un sabotaje y reserva");
    expect(texto()).toContain("En curso");
  });
});

describe("límites y fallos", () => {
  it("sin cupos bloquea la reserva y ofrece empezar de cero", async () => {
    const api = apiFalsa();
    api.crearSesion.mockResolvedValue({ sesionId: "s1", cuposDisponibles: 0 });

    await abrir(api);

    expect(texto()).toContain("Ya no quedan cupos en este tour.");
    expect(bloqueado("Reservar y atacar")).toBe("true");
    expect(boton("Reservar y atacar").hasAttribute("disabled")).toBe(false);
  });

  it("con el límite de la sesión bloquea, y empezar de cero limpia y usa otra", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));
    await abrir(api);
    await pulsar("Reservar y atacar");
    expect(bloqueado("Reservar y atacar")).toBe("true");
    api.crearSesion.mockResolvedValue({ sesionId: "s2", cuposDisponibles: 10 });

    await pulsar("Empezar de cero");

    expect(texto()).not.toContain("Usaste tus 20 intentos.");
    api.reservar.mockResolvedValue({ reservaId: "r9" });
    await pulsar("Reservar y atacar");
    expect(api.reservar.mock.calls.at(-1)![1].sesionId).toBe("s2");
  });

  it("empezar de cero no admite dos pulsaciones", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));
    await abrir(api);
    await pulsar("Reservar y atacar");
    api.crearSesion.mockClear();
    api.crearSesion.mockReturnValue(new Promise(() => {}));

    await pulsar("Empezar de cero");
    await pulsar("Empezar de cero");

    expect(api.crearSesion).toHaveBeenCalledOnce();
    expect(bloqueado("Empezar de cero")).toBe("true");
  });

  it("una lectura vieja de cupos no devuelve la sesión anterior", async () => {
    const api = terminar();
    let responder = () => {};
    api.leerSesion.mockReturnValueOnce(
      new Promise((listo) => {
        responder = () => listo({ sesionId: "s1", cuposDisponibles: 9 });
      }),
    );
    await abrir(api);
    await pulsar("Reservar y atacar");
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_SESION"));
    await pulsar("Reservar y atacar");
    api.crearSesion.mockResolvedValue({ sesionId: "s2", cuposDisponibles: 10 });
    await pulsar("Empezar de cero");

    await act(async () => responder());
    api.reservar.mockResolvedValue({ reservaId: "r9" });
    await pulsar("Reservar y atacar");

    expect(api.reservar.mock.calls.at(-1)![1].sesionId).toBe("s2");
  });

  it("con el límite diario muestra la pausa", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(429, "LIMITE_DIARIO"));
    await abrir(api);

    await pulsar("Reservar y atacar");

    expect(texto()).toContain("La demo está en pausa por hoy");
  });

  it("si tarda demasiado, volver a consultar pregunta otra vez", async () => {
    const api = apiFalsa();
    await abrir(api);
    await pulsar("Reservar y atacar");
    await pasar(60_000);
    api.verReserva.mockResolvedValue(confirmada({ sabotajes: ["DOBLE_CLIC"] }));

    await pulsar("Volver a consultar");

    expect(texto()).toContain("La reserva llegó completa");
  });

  it("un 503 al reservar deja reintentar y devuelve al panel lo que se va a mandar", async () => {
    const api = apiFalsa();
    api.reservar.mockRejectedValue(new ErrorApi(503, "NO_DISPONIBLE"));
    await abrir(api);
    await pulsar("Reservar y atacar");
    await pulsar(/Tumbar/, "switch");
    await pulsar(/Quitar defensas/, "switch");

    await pulsar("Intentar de nuevo");

    expect(marcado(/Tumbar/)).toBe("false");
    expect(marcado(/Quitar defensas/)).toBe("false");
    expect(marcado(/Doble clic/)).toBe("true");
  });
});

describe("StrictMode", () => {
  it("crea una sola sesión", async () => {
    const api = apiFalsa();

    render(
      <StrictMode>
        <App api={api} />
      </StrictMode>,
    );
    await pasar(0);

    expect(api.crearSesion).toHaveBeenCalledOnce();
  });
});
