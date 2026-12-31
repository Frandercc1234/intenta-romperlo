import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const WEB = "https://main.dwhsoh6fthn6i.amplifyapp.com";
const leer = (ruta: string) => readFileSync(new URL(`../${ruta}`, import.meta.url));
const pagina = leer("index.html").toString().replace(/\s+/g, " ");
const meta = (nombre: string) =>
  new RegExp(`(?:property|name)="${nombre}" content="([^"]*)"`).exec(pagina)?.[1];

describe("vista previa al compartir", () => {
  it("dirección completa, imagen y tarjeta grande", () => {
    expect(meta("og:url")).toBe(`${WEB}/`);
    expect(meta("og:image")).toBe(`${WEB}/social.png`);
    expect(meta("og:image:alt")).toMatch(/6 charges.*1/);
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("twitter:image")).toBe(`${WEB}/social.png`);
  });

  it("la imagen mide 1200 x 630, como se declara", () => {
    const png = leer("public/social.png");
    // El ancho y el alto van en la cabecera IHDR de todo PNG.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect([meta("og:image:width"), meta("og:image:height")]).toEqual(["1200", "630"]);
  });
});
