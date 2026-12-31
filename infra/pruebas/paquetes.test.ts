import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { crearApp } from "../lib/crear-app.ts";
import { ENTORNO, propsApp } from "./sintetizar.ts";

// Un paquete roto solo se vería al invocar la Lambda en AWS. Aquí se carga cada uno.
it("cada Lambda se empaqueta y su código exporta handler", () => {
  const outdir = mkdtempSync(join(tmpdir(), "cdk-"));
  try {
    const { app } = crearApp(
      ENTORNO,
      propsApp({ outdir, context: { "aws:cdk:bundling-stacks": ["**"] } }),
    );
    const cargar = createRequire(import.meta.url);
    const paquetes = app
      .synth()
      .getStackByName("IntentaRomperlo")
      .dependencies.flatMap((d) => ("contents" in d ? [d] : []))
      .flatMap((assets) => Object.values((assets as AssetsConFicheros).contents.files))
      .map((fichero) => join(outdir, fichero.source.path, "index.js"))
      .filter((ruta) => existsSync(ruta));

    expect(paquetes).toHaveLength(5);
    for (const ruta of paquetes) {
      expect(typeof (cargar(ruta) as { handler: unknown }).handler).toBe("function");
    }
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}, 120_000);

interface AssetsConFicheros {
  contents: { files: Record<string, { source: { path: string } }> };
}
