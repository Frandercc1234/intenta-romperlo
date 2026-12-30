import { describe, expect, it } from "vitest";
import { cargo, devolucion, evento, reserva } from "./ejemplos.ts";
import { calcularReporte } from "./reporte.ts";

describe("calcularReporte", () => {
  it("devuelve null si la reserva no está auditada", () => {
    const sinAuditar = reserva();
    delete sinAuditar.auditada;

    expect(calcularReporte(sinAuditar, [], [cargo])).toBeNull();
  });

  it.each(["EN_PROCESO", "COMPENSANDO"] as const)("devuelve null si sigue en %s", (estado) => {
    expect(calcularReporte(reserva({ estado }), [], [])).toBeNull();
  });

  it("copia el modo y el estado de la reserva", () => {
    const reporte = calcularReporte(reserva({ defensas: false, estado: "CANCELADA" }), [], []);

    expect(reporte).toMatchObject({ defensas: false, estado: "CANCELADA" });
  });

  it("cuenta los cobros y las devoluciones desde los movimientos", () => {
    const reporte = calcularReporte(reserva(), [], [cargo, cargo, cargo, devolucion]);

    expect(reporte).toMatchObject({ cobrosHechos: 3, cobrosReembolsados: 1 });
  });

  it("cuenta las peticiones repetidas", () => {
    const eventos = [evento("PETICION_REPETIDA"), evento("PETICION_REPETIDA")];

    expect(calcularReporte(reserva(), eventos, [])?.peticionesRepetidas).toBe(2);
  });

  it("suma como reintentos los cobros sin respuesta y los avisos fallidos", () => {
    const eventos = [
      evento("COBRO_SIN_RESPUESTA"),
      evento("COBRO_SIN_RESPUESTA"),
      evento("AVISO_FALLO"),
      evento("COBRO_REPETIDO_EVITADO"),
    ];

    expect(calcularReporte(reserva(), eventos, [])?.reintentos).toBe(3);
  });

  it.each([
    ["HECHO", true],
    ["EN_ESPERA", false],
    ["PENDIENTE", false],
    ["FALLIDO", false],
  ] as const)("con el aviso en %s, avisoEnviado es %s", (aviso, enviado) => {
    expect(calcularReporte(reserva({}, aviso), [], [])?.avisoEnviado).toBe(enviado);
  });

  it.each(["GUIA_CONFIRMADO", "SIN_CUPO", "CUPO_LIBERADO", "RESERVA_ABANDONADA"] as const)(
    "mide la duración desde RESERVA_CREADA hasta %s",
    (fin) => {
      const eventos = [evento("AVISO_ENVIADO", 9000), evento(fin, 4200), evento("RESERVA_CREADA")];

      expect(calcularReporte(reserva(), eventos, [])?.duracionMs).toBe(4200);
    },
  );

  it("da duración 0 si no hay evento de cierre", () => {
    expect(calcularReporte(reserva(), [evento("RESERVA_CREADA")], [])?.duracionMs).toBe(0);
  });
});
