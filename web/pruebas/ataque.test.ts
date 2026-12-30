import { describe, expect, it } from "vitest";
import { leerAtaque } from "../src/logica/ataque.ts";

const nada = { sabotajes: null, sinDefensas: false };

describe("el ataque que trae la URL", () => {
  it("sin parámetros no prepara nada", () => {
    expect(leerAtaque("")).toEqual(nada);
    expect(leerAtaque("?lang=es&prueba=1")).toEqual(nada);
  });

  it("lee uno o varios sabotajes separados por coma", () => {
    expect(leerAtaque("?ataque=doble").sabotajes).toEqual(["DOBLE_CLIC"]);
    expect(leerAtaque("?ataque=cobro").sabotajes).toEqual(["COBRO_CAE"]);
    expect(leerAtaque("?ataque=avisos,doble").sabotajes).toEqual(["DOBLE_CLIC", "AVISOS_APAGADOS"]);
  });

  it("defensas=no las quita, con o sin ataque", () => {
    expect(leerAtaque("?defensas=no")).toEqual({ sabotajes: null, sinDefensas: true });
    expect(leerAtaque("?ataque=cobro&defensas=no&lang=es&prueba=1")).toEqual({
      sabotajes: ["COBRO_CAE"],
      sinDefensas: true,
    });
  });

  it.each([
    "?ataque=&defensas=",
    "?ataque",
    "?ataque=,,,",
    "?ataque=fuego",
    "?ataque=COBRO",
    "?ataque=COBRO_CAE",
    "?ataque=constructor,__proto__,toString",
    "?defensas=si",
    "?defensas=NO",
    "?defensas=false",
    "?Ataque=cobro",
  ])("ignora lo que no conoce: %s", (busqueda) => {
    expect(leerAtaque(busqueda)).toEqual(nada);
  });

  it("de una lista mezclada se queda con lo conocido", () => {
    expect(leerAtaque("?ataque=fuego,cobro,,nada").sabotajes).toEqual(["COBRO_CAE"]);
  });

  it("perdona los espacios de un enlace escrito a mano", () => {
    expect(leerAtaque("?ataque=cobro,%20avisos+").sabotajes).toEqual([
      "COBRO_CAE",
      "AVISOS_APAGADOS",
    ]);
  });

  it("los repetidos cuentan una vez, también si el parámetro se repite", () => {
    expect(leerAtaque("?ataque=cobro,cobro").sabotajes).toEqual(["COBRO_CAE"]);
    expect(leerAtaque("?ataque=cobro&ataque=avisos&ataque=cobro").sabotajes).toEqual([
      "COBRO_CAE",
      "AVISOS_APAGADOS",
    ]);
    expect(leerAtaque("?defensas=si&defensas=no").sinDefensas).toBe(true);
  });
});
