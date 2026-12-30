import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { manejar } from "../src/worker/handler.ts";

const mensaje = { reservaId: randomUUID(), paso: "cupo", intento: 1 };
const evento = (body: string) => ({ Records: [{ messageId: "m1", body }] });
const fallido = { batchItemFailures: [{ itemIdentifier: "m1" }] };

describe("handler del worker", () => {
  it("procesa el mensaje de la cola", async () => {
    const procesar = vi.fn(async () => {});

    const resultado = await manejar(procesar, evento(JSON.stringify(mensaje)));

    expect(procesar).toHaveBeenCalledExactlyOnceWith(mensaje);
    expect(resultado).toEqual({ batchItemFailures: [] });
  });

  it("si el proceso falla, SQS tiene que volver a entregarlo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const procesar = async () => {
      throw new Error("x");
    };

    expect(await manejar(procesar, evento(JSON.stringify(mensaje)))).toEqual(fallido);
  });

  it.each(["no es json", JSON.stringify({ ...mensaje, paso: "otro" })])(
    "no procesa un mensaje mal formado (%s)",
    async (body) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const procesar = vi.fn(async () => {});

      expect(await manejar(procesar, evento(body))).toEqual(fallido);
      expect(procesar).not.toHaveBeenCalled();
    },
  );
});
