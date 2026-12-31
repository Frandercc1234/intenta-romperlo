import type { Plugin } from "vite";

const FUENTE = /archivo-latin-standard-normal-.*\.woff2$/;

/**
 * Pide la fuente de los textos junto con la página. Sin esto el navegador la descubre al leer el
 * CSS: maqueta una vez con la de reserva y otra vez al llegar, y en un teléfono eso bloquea.
 */
export function precargarFuente(): Plugin {
  return {
    name: "precargar-fuente",
    transformIndexHtml: {
      order: "post",
      handler(_, { bundle }) {
        if (!bundle) return;
        const fuente = Object.keys(bundle).find((archivo) => FUENTE.test(archivo));
        if (!fuente) throw new Error("No está la fuente que hay que precargar");
        const attrs = { rel: "preload", as: "font", type: "font/woff2", crossorigin: "" };
        return [{ tag: "link", attrs: { ...attrs, href: `/${fuente}` }, injectTo: "head" }];
      },
    },
  };
}
