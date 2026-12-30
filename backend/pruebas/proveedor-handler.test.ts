import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { manejar } from "../src/proveedor/handler.ts";
import type { Proveedor } from "../src/proveedor/proveedor.ts";

const reservaId = randomUUID();
const clave = `${reservaId}:cobro`;

/** Un proveedor falso: aquí solo se prueba qué entradas llegan hasta él. */
function falso() {
  const llamadas: unknown[][] = [];
  const respuesta = { estado: "CAPTURADO" as const, repetido: false };
  const proveedor: Proveedor = {
    cobrar: async (...args) => (llamadas.push(["cobrar", ...args]), respuesta),
    reembolsar: async (...args) => (llamadas.push(["reembolsar", ...args]), respuesta),
  };
  return { proveedor, llamadas };
}

const cobrar = { operacion: "cobrar", clave, monto: 85, simularCaida: false };

describe("handler del proveedor", () => {
  it.each([clave, `${clave}:${randomUUID()}`])("cobra con la clave %s", async (buena) => {
    const { proveedor, llamadas } = falso();

    await manejar(proveedor, { ...cobrar, clave: buena });

    expect(llamadas).toEqual([["cobrar", buena, 85, false]]);
  });

  it("reembolsa", async () => {
    const { proveedor, llamadas } = falso();

    await manejar(proveedor, { operacion: "reembolsar", clave });

    expect(llamadas).toEqual([["reembolsar", clave]]);
  });

  it.each([
    ["una clave sin reservaId", { clave: "cobro" }],
    ["una clave con un reservaId que no es UUID", { clave: "abc:cobro" }],
    ["una clave que no dice cobro", { clave: `${reservaId}:pago` }],
    ["una clave sin sufijo", { clave: reservaId }],
    ["una clave con un final que no es UUID", { clave: `${clave}:abc` }],
    ["una clave con partes de más", { clave: `${clave}:${randomUUID()}:x` }],
    ["un salto de línea al final", { clave: `${clave}\n` }],
    ["un monto negativo", { monto: -85 }],
    ["un monto con decimales", { monto: 8.5 }],
    ["un campo de más", { extra: true }],
    ["una operación desconocida", { operacion: "borrar" }],
    ["sin simularCaida", { simularCaida: undefined }],
  ])("rechaza %s sin llamar al proveedor", async (_caso, cambios) => {
    const { proveedor, llamadas } = falso();

    await expect(manejar(proveedor, { ...cobrar, ...cambios })).rejects.toThrow();
    expect(llamadas).toEqual([]);
  });
});
