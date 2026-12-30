import { describe, expect, it } from "vitest";
import { reservaDeCobro } from "../src/datos/claves.ts";

describe("reservaDeCobro", () => {
  it.each([
    ["abc:cobro", "abc"],
    ["abc:cobro:def", "abc"],
    ["abc", "abc"],
  ])("de %s saca %s", (clave, reservaId) => {
    expect(reservaDeCobro(clave)).toBe(reservaId);
  });
});
