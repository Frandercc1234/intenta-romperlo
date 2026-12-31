import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { leerConfiguracion } from "../lib/configuracion.ts";
import { ENTORNO } from "./sintetizar.ts";

describe("configuración", () => {
  it("lee el correo y el origen", () => {
    expect(leerConfiguracion(ENTORNO)).toEqual({
      correoAlertas: ENTORNO.CORREO_ALERTAS,
      origenWeb: ENTORNO.WEB_ORIGIN,
    });
  });

  it.each(["CORREO_ALERTAS", "WEB_ORIGIN"])("sin %s falla y dice cuál falta", (nombre) => {
    expect(() => leerConfiguracion({ ...ENTORNO, [nombre]: "" })).toThrow(`Falta ${nombre}`);
  });

  it.each([
    "*",
    "https://*.example.com",
    "https://demo.example.com/",
    "https://demo.example.com/ruta",
    "http://demo.example.com",
    "demo.example.com",
  ])("rechaza el origen «%s»", (WEB_ORIGIN) => {
    expect(() => leerConfiguracion({ ...ENTORNO, WEB_ORIGIN })).toThrow("WEB_ORIGIN");
  });

  it("no repite un correo mal escrito", () => {
    expect(() => leerConfiguracion({ ...ENTORNO, CORREO_ALERTAS: "privado-sin-arroba" })).toThrow(
      /^(?!.*privado).*CORREO_ALERTAS/,
    );
  });

  it("synth se corta con ese mensaje y sin traza", () => {
    const entorno: NodeJS.ProcessEnv = { ...process.env, WEB_ORIGIN: ENTORNO.WEB_ORIGIN };
    delete entorno.CORREO_ALERTAS;

    const { status, stderr } = spawnSync(
      process.execPath,
      [fileURLToPath(new URL("../bin/app.ts", import.meta.url))],
      { env: entorno, encoding: "utf8" },
    );

    expect(status).toBe(1);
    expect(stderr).toContain("Falta CORREO_ALERTAS");
    expect(stderr).not.toContain("    at ");
  }, 60_000);
});
