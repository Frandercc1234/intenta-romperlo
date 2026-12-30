import { Hono } from "hono";
import { cors } from "hono/cors";
import { crearApp } from "../api/app.ts";
import type { Datos } from "../datos/cliente.ts";
import { crearProveedor } from "../proveedor/proveedor.ts";
import { proveedorEnMemoria } from "../puertos/proveedor-memoria.ts";
import type { Contexto } from "../worker/contexto.ts";
import { rescatar } from "../vigilante/rescatar.ts";
import { procesar } from "../worker/procesar.ts";
import { colaLocal } from "./cola-local.ts";

/** API, worker y proveedor en un solo proceso. El proveedor usa sus tiempos reales. */
export function crearLocal(datos: Datos, origen: string) {
  const ahora = () => new Date();
  const cola = colaLocal((mensaje) => procesar(contexto, mensaje));
  const proveedor = proveedorEnMemoria(crearProveedor(datos));
  const contexto: Contexto = { datos, cola, proveedor, ahora };

  // El CORS que en AWS pone API Gateway.
  const app = new Hono();
  app.use(
    cors({
      origin: [origen],
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["content-type", "idempotency-key"],
    }),
  );
  app.route("/", crearApp({ datos, cola, ahora }));

  /** Retoma lo que quedó a medias: la cola vive en memoria y se pierde al apagar. */
  const vigilar = () => rescatar({ datos, cola, ahora });

  return { app, cola, vigilar };
}
