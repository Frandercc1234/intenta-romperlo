import { describe, expect, it } from "vitest";
import { crearDatos } from "../src/datos/cliente.ts";

describe("crearDatos", () => {
  it("rechaza un endpoint vacío en vez de irse a AWS", () => {
    expect(() => crearDatos("tabla", "")).toThrow("endpoint vacío");
  });
});
