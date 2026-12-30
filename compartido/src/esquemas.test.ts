import { describe, expect, it } from "vitest";
import { claveIdempotencia, crearReserva, id, mensajeCola } from "./esquemas.ts";
import { reserva } from "./ejemplos.ts";

const { sesionId, reservaId } = reserva();
const peticion = { sesionId, sabotajes: [] };

describe("crearReserva", () => {
  it("pone defensas en true y prueba en false si no vienen", () => {
    expect(crearReserva.parse(peticion)).toEqual({ ...peticion, defensas: true, prueba: false });
  });

  it("acepta los tres sabotajes juntos", () => {
    const sabotajes = ["DOBLE_CLIC", "COBRO_CAE", "AVISOS_APAGADOS"];

    expect(crearReserva.safeParse({ ...peticion, sabotajes }).success).toBe(true);
  });

  it.each([
    ["un sabotaje desconocido", { sabotajes: ["OTRO"] }],
    ["un sabotaje repetido", { sabotajes: ["DOBLE_CLIC", "DOBLE_CLIC"] }],
    ["un campo de más", { monto: 1 }],
    ["un sesionId que no es UUID v4", { sesionId: "1" }],
    ["defensas que no es booleano", { defensas: "false" }],
  ])("rechaza %s", (_caso, cambios) => {
    expect(crearReserva.safeParse({ ...peticion, ...cambios }).success).toBe(false);
  });
});

describe("identificadores", () => {
  it("un id debe ser UUID v4", () => {
    expect(id.safeParse(reservaId).success).toBe(true);
    expect(id.safeParse("3f0e1c52-8d4a-1b7e-9a3c-2f6d5e8b1a90").success).toBe(false);
  });

  it("la clave de idempotencia acepta cualquier UUID y nada más", () => {
    expect(claveIdempotencia.safeParse("3f0e1c52-8d4a-1b7e-9a3c-2f6d5e8b1a90").success).toBe(true);
    expect(claveIdempotencia.safeParse("abc").success).toBe(false);
  });
});

describe("mensajeCola", () => {
  it.each(["cupo", "cobro", "guia", "aviso", "auditar"])("acepta el paso %s", (paso) => {
    expect(mensajeCola.safeParse({ reservaId, paso, intento: 1 }).success).toBe(true);
  });

  it.each([
    ["intento 0", { intento: 0 }],
    ["intento con decimales", { intento: 1.5 }],
    ["un paso desconocido", { paso: "pagar" }],
    ["un campo de más", { extra: true }],
  ])("rechaza %s", (_caso, cambios) => {
    const mensaje = { reservaId, paso: "cupo", intento: 1, ...cambios };

    expect(mensajeCola.safeParse(mensaje).success).toBe(false);
  });
});
