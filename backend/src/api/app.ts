import { claveIdempotencia, crearReserva as esquema, id } from "@intenta-romperlo/compartido";
import type { CodigoError } from "@intenta-romperlo/compartido";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { Datos } from "../datos/cliente.ts";
import { leerContador } from "../datos/contador.ts";
import { crearSesion, leerSesion } from "../datos/sesiones.ts";
import type { Cola } from "../puertos/cola.ts";
import { encenderAvisos } from "./encender-avisos.ts";
import { crear } from "./reservar.ts";
import { verReserva } from "./ver-reserva.ts";

export interface Dependencias {
  datos: Datos;
  cola: Cola;
  ahora: () => Date;
}

const ESTADO_HTTP = {
  ENTRADA_INVALIDA: 400,
  SESION_NO_EXISTE: 404,
  RESERVA_NO_EXISTE: 404,
  AVISO_NO_PENDIENTE: 409,
  LIMITE_SESION: 429,
  LIMITE_DIARIO: 429,
  NO_DISPONIBLE: 503,
} as const satisfies Record<CodigoError, number>;

const fallo = (c: Context, codigo: CodigoError) =>
  c.json({ error: { codigo } }, ESTADO_HTTP[codigo]);

/** El id de sesión se revisa en la ruta: si no es un UUID es un 404, no un 400. */
const cuerpoReserva = esquema.extend({ sesionId: z.string() });

/** La API. Las cabeceras CORS las pone API Gateway en AWS y el servidor local en local. */
export function crearApp({ datos, cola, ahora }: Dependencias) {
  const app = new Hono();

  app.use(async (c, next) => {
    await next();
    c.res.headers.set("Cache-Control", "no-store");
  });
  // En AWS la consulta previa del navegador llega hasta acá y exige un 2xx.
  app.options("*", (c) => c.body(null, 204));
  app.use(bodyLimit({ maxSize: 2048, onError: (c) => fallo(c, "ENTRADA_INVALIDA") }));
  // Nunca salen trazas ni mensajes internos.
  app.onError((error, c) => {
    console.error(error);
    return fallo(c, "NO_DISPONIBLE");
  });

  app.post("/sesiones", async (c) => {
    const { sesionId, cuposDisponibles } = await crearSesion(datos, ahora());
    return c.json({ sesionId, cuposDisponibles }, 201);
  });

  app.get("/sesiones/:id", async (c) => {
    const valido = id.safeParse(c.req.param("id"));
    const sesion = valido.success ? await leerSesion(datos, valido.data) : null;
    if (!sesion) return fallo(c, "SESION_NO_EXISTE");
    const { sesionId, cuposDisponibles, reservasCreadas } = sesion;
    return c.json({ sesionId, cuposDisponibles, reservasCreadas });
  });

  app.post("/reservas", async (c) => {
    const clave = claveIdempotencia.safeParse(c.req.header("Idempotency-Key"));
    const cuerpo = cuerpoReserva.safeParse(await c.req.json().catch(() => undefined));
    if (!clave.success || !cuerpo.success) return fallo(c, "ENTRADA_INVALIDA");
    if (!id.safeParse(cuerpo.data.sesionId).success) return fallo(c, "SESION_NO_EXISTE");

    const creada = await crear({ datos, cola, ahora }, { ...cuerpo.data, clave: clave.data });
    if (!creada.ok) return fallo(c, creada.error);
    const { reserva, repetida } = creada;
    return c.json({ reservaId: reserva.reservaId, repetida }, repetida ? 200 : 202);
  });

  app.get("/reservas/:id", async (c) => {
    const valido = id.safeParse(c.req.param("id"));
    const vista = valido.success ? await verReserva(datos, valido.data) : null;
    return vista ? c.json(vista) : fallo(c, "RESERVA_NO_EXISTE");
  });

  app.post("/reservas/:id/avisos/encender", async (c) => {
    const valido = id.safeParse(c.req.param("id"));
    if (!valido.success) return fallo(c, "RESERVA_NO_EXISTE");
    const error = await encenderAvisos({ datos, cola, ahora }, valido.data);
    return error ? fallo(c, error) : c.json({ ok: true }, 202);
  });

  app.get("/contador", async (c) => c.json(await leerContador(datos)));

  return app;
}
