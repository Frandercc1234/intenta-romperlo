import { describe, expect, it } from "vitest";
import { cargo, devolucion, reserva } from "./ejemplos.ts";
import { elegirMensaje } from "./mensaje.ts";
import { calcularReporte } from "./reporte.ts";
import type { EstadoPaso, Movimiento, Reserva } from "./tipos.ts";

function mensajeDe(
  cambios: Partial<Reserva>,
  movimientos: Movimiento[],
  aviso: EstadoPaso = "HECHO",
) {
  const datos = reserva(cambios, aviso);
  const reporte = calcularReporte(datos, [], movimientos);
  if (!reporte) throw new Error("la reserva de ejemplo debe tener reporte");
  return elegirMensaje(datos, reporte);
}

const canceladaPorCobro = {
  estado: "CANCELADA",
  motivoCancelacion: "COBRO_SIN_CONFIRMAR",
} as const;
const canceladaSinCupo = { estado: "CANCELADA", motivoCancelacion: "SIN_CUPO" } as const;

describe.each([
  ["con defensas", true],
  ["sin defensas", false],
])("elegirMensaje %s", (_modo, defensas) => {
  it("cancelada sin cupo", () => {
    expect(mensajeDe({ defensas, ...canceladaSinCupo }, [], "PENDIENTE")).toBe(
      "CANCELADA_SIN_CUPO",
    );
  });

  it("cancelada por cobro, con el dinero devuelto", () => {
    const movimientos = [cargo, devolucion];

    expect(mensajeDe({ defensas, ...canceladaPorCobro }, movimientos, "PENDIENTE")).toBe(
      "CANCELADA_COBRO",
    );
  });

  it("cancelada por cobro, sin ningún cargo", () => {
    expect(mensajeDe({ defensas, ...canceladaPorCobro }, [], "PENDIENTE")).toBe(
      "CANCELADA_SIN_COBRO",
    );
  });

  it("cancelada con dinero sin devolver, antes que cobro doble", () => {
    const movimientos = [cargo, cargo, cargo];

    expect(mensajeDe({ defensas, ...canceladaPorCobro }, movimientos, "PENDIENTE")).toBe(
      "DINERO_SIN_DEVOLVER",
    );
  });

  it("más de un cobro", () => {
    expect(mensajeDe({ defensas, sabotajes: ["DOBLE_CLIC"] }, [cargo, cargo])).toBe(
      "COBRO_REPETIDO",
    );
  });

  it("cobro doble antes que aviso perdido", () => {
    expect(mensajeDe({ defensas }, [cargo, cargo], "FALLIDO")).toBe("COBRO_REPETIDO");
  });

  it("aviso perdido", () => {
    const sabotajes = ["AVISOS_APAGADOS" as const];

    expect(mensajeDe({ defensas, sabotajes }, [cargo], "FALLIDO")).toBe("AVISO_PERDIDO");
  });

  it("confirmada con un sabotaje que no hizo daño", () => {
    expect(mensajeDe({ defensas, sabotajes: ["DOBLE_CLIC"] }, [cargo])).toBe(
      "CONFIRMADA_AVISO_ENVIADO",
    );
  });
});

describe("elegirMensaje según el aviso y el modo", () => {
  it("confirmada con defensas y aviso enviado", () => {
    expect(mensajeDe({}, [cargo])).toBe("CONFIRMADA_AVISO_ENVIADO");
  });

  it.each(["EN_ESPERA", "PENDIENTE"] as const)("confirmada con el aviso en %s", (aviso) => {
    const sabotajes = ["AVISOS_APAGADOS" as const];

    expect(mensajeDe({ sabotajes }, [cargo], aviso)).toBe("CONFIRMADA_AVISO_EN_ESPERA");
  });

  it("sin defensas y sin sabotaje, todo bien", () => {
    expect(mensajeDe({ defensas: false }, [cargo])).toBe("SIN_SABOTAJE_CON_SUERTE");
  });
});
