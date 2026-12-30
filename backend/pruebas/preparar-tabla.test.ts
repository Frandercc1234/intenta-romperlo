import { ResourceInUseException } from "@aws-sdk/client-dynamodb";
import { describe, expect, it, vi } from "vitest";
import { prepararTabla } from "../src/local/preparar-tabla.ts";

const sinConexion = () =>
  Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
const rapido = { esperaMs: 1 };

describe("preparar la tabla local", () => {
  it("reintenta mientras DynamoDB Local no acepta conexiones", async () => {
    const crear = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(sinConexion())
      .mockRejectedValueOnce(sinConexion())
      .mockResolvedValue();

    await prepararTabla(crear, rapido);

    expect(crear).toHaveBeenCalledTimes(3);
  });

  it("si la tabla ya existe, sigue", async () => {
    const existe = new ResourceInUseException({ message: "existe", $metadata: {} });
    const crear = vi.fn(() => Promise.reject(existe));

    await prepararTabla(crear, rapido);

    expect(crear).toHaveBeenCalledTimes(1);
  });

  it("si no responde nunca, falla después de unos segundos", async () => {
    const crear = vi.fn(() => Promise.reject(sinConexion()));

    await expect(prepararTabla(crear, rapido)).rejects.toThrow("ECONNREFUSED");
    expect(crear).toHaveBeenCalledTimes(10);
  });
});
