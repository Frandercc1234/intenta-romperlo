import { randomUUID } from "node:crypto";
import type { MensajeCola } from "@intenta-romperlo/compartido";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { colaLocal } from "../src/local/cola-local.ts";

const mensaje = (): MensajeCola => ({ reservaId: randomUUID(), paso: "cupo", intento: 1 });

describe("cola local", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("entrega cuando pasa la espera, no antes", async () => {
    const entregar = vi.fn(async () => {});
    const m = mensaje();
    await colaLocal(entregar).enviar(m, 2);

    await vi.advanceTimersByTimeAsync(1999);
    expect(entregar).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(entregar).toHaveBeenCalledExactlyOnceWith(m);
  });

  it("si el worker falla, reentrega hasta 5 veces y lo deja", async () => {
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const entregar = vi.fn(async () => {
      throw new Error("x");
    });
    await colaLocal(entregar, { reentregaMs: 100 }).enviar(mensaje(), 0);

    await vi.advanceTimersByTimeAsync(10_000);

    expect(entregar).toHaveBeenCalledTimes(5);
    // Cada fallo queda a la vista, no solo el último.
    expect(registro).toHaveBeenCalledTimes(5);
    expect(registro).toHaveBeenLastCalledWith(expect.stringContaining("DLQ"), expect.anything());
  });

  it("procesa otro mensaje mientras uno sigue en curso", async () => {
    let enCurso = 0;
    let maximo = 0;
    const cola = colaLocal(async () => {
      maximo = Math.max(maximo, ++enCurso);
      await new Promise((listo) => setTimeout(listo, 1000));
      enCurso--;
    });
    await cola.enviar(mensaje(), 0);
    await cola.enviar(mensaje(), 0);

    await vi.advanceTimersByTimeAsync(2000);

    expect(maximo).toBe(2);
  });

  it("detener descarta lo que no salió", async () => {
    const entregar = vi.fn(async () => {});
    const cola = colaLocal(entregar);
    await cola.enviar(mensaje(), 1);

    cola.detener();
    await vi.advanceTimersByTimeAsync(5000);

    expect(entregar).not.toHaveBeenCalled();
  });
});
