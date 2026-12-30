/** El entorno del worker para las pruebas: cola y proveedor en memoria, sin esperas reales. */
import { randomUUID } from "node:crypto";
import type { MensajeCola, Sabotaje } from "@intenta-romperlo/compartido";
import { PutCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { listarCobros } from "../../src/datos/cobros.ts";
import type { Datos } from "../../src/datos/cliente.ts";
import { leerContador } from "../../src/datos/contador.ts";
import { listarEventos } from "../../src/datos/eventos.ts";
import { listarMovimientos } from "../../src/datos/movimientos.ts";
import { crearReserva, leerReserva } from "../../src/datos/reservas.ts";
import { crearSesion, leerSesion } from "../../src/datos/sesiones.ts";
import { crearProveedor } from "../../src/proveedor/proveedor.ts";
import { ColaEnMemoria } from "../../src/puertos/cola-memoria.ts";
import { proveedorEnMemoria } from "../../src/puertos/proveedor-memoria.ts";
import { TiempoAgotado, type ProveedorPagos } from "../../src/puertos/proveedor-pagos.ts";
import type { Contexto } from "../../src/worker/contexto.ts";
import { procesar } from "../../src/worker/procesar.ts";

export const MAX_ENTREGAS = 5;
const SIN_ESTADO = [
  "COBRO_SIN_RESPUESTA",
  "AVISO_FALLO",
  "COBRO_REPETIDO_EVITADO",
  "PETICION_REPETIDA",
];

export interface Mundo extends Contexto {
  cola: ColaEnMemoria;
}

/** `datosProveedor` permite darle al proveedor un cliente con la defensa rota. */
export function crearMundo(datos: Datos, datosProveedor = datos): Mundo {
  const proveedor = crearProveedor(datosProveedor, {
    esperarCaida: () => Promise.reject(new TiempoAgotado()),
  });
  return {
    datos,
    cola: new ColaEnMemoria(),
    proveedor: proveedorEnMemoria(proveedor),
    ahora: () => new Date(),
  };
}

/** El mismo mundo con el proveedor cambiado en una o dos operaciones. */
export function conProveedor(mundo: Mundo, cambios: Partial<ProveedorPagos>): Mundo {
  return { ...mundo, proveedor: { ...mundo.proveedor, ...cambios } };
}

export const mensaje = (reservaId: string, paso: MensajeCola["paso"], intento = 1) => ({
  reservaId,
  paso,
  intento,
});

export interface Pedido {
  sabotajes?: Sabotaje[];
  sesionId?: string;
  prueba?: boolean;
}

/** Hace lo que hará la API: crea la reserva y manda el paso `cupo`. Dos veces con DOBLE_CLIC. */
export async function reservar(mundo: Mundo, pedido: Pedido = {}) {
  const { sabotajes = [], prueba = false } = pedido;
  const sesionId = pedido.sesionId ?? (await crearSesion(mundo.datos)).sesionId;
  const nueva = { sesionId, clave: randomUUID(), sabotajes, defensas: true, prueba };
  let reservaId = "";
  for (let i = 0; i < (sabotajes.includes("DOBLE_CLIC") ? 2 : 1); i++) {
    const creada = await crearReserva(mundo.datos, nueva);
    if (!creada.ok) throw new Error(creada.error);
    reservaId = creada.reserva.reservaId;
    await mundo.cola.enviar(mensaje(reservaId, "cupo"), 0);
  }
  return { reservaId, sesionId };
}

export class Corte extends Error {}

/**
 * Entrega los mensajes hasta vaciar la cola. Como SQS, vuelve a entregar el que falla por un
 * corte, hasta 5 veces. `entregas` manda cada mensaje más de una vez.
 */
export async function correr(mundo: Mundo, { entregas = 1 } = {}) {
  const fallidas = new Map<MensajeCola, number>();
  for (let vueltas = 0; mundo.cola.pendientes.length > 0; vueltas++) {
    if (vueltas > 200) throw new Error("la cola no se vacía");
    const siguiente = mundo.cola.pendientes.shift()!;
    try {
      for (let i = 0; i < entregas; i++) await procesar(mundo, siguiente.mensaje);
    } catch (error) {
      if (!(error instanceof Corte)) throw error;
      const veces = (fallidas.get(siguiente.mensaje) ?? 0) + 1;
      fallidas.set(siguiente.mensaje, veces);
      if (veces < MAX_ENTREGAS) mundo.cola.pendientes.push(siguiente);
    }
  }
}

/** Lo que hará la API en el paso 6 al encender los avisos. */
export async function encenderAvisos(mundo: Mundo, reservaId: string) {
  await mundo.datos.doc.send(
    new UpdateCommand({
      TableName: mundo.datos.tabla,
      Key: { PK: `RES#${reservaId}`, SK: "META" },
      UpdateExpression: "SET avisosApagados = :no, pasos.aviso.estado = :pendiente",
      ExpressionAttributeValues: { ":no": false, ":pendiente": "PENDIENTE" },
    }),
  );
  await mundo.cola.enviar(mensaje(reservaId, "aviso"), 0);
}

/**
 * Corta el proceso en el punto número `en`. Hay un punto antes y otro después de cada escritura,
 * de cada envío a la cola y de cada llamada al proveedor.
 */
export function cortando(mundo: Mundo, en: (punto: number) => boolean) {
  const cuenta = { puntos: 0, cortes: 0 };
  const punto = () => {
    if (en(++cuenta.puntos)) {
      cuenta.cortes++;
      throw new Corte();
    }
  };
  const alrededor = async <T>(hacer: () => Promise<T>) => {
    punto();
    try {
      return await hacer();
    } finally {
      punto();
    }
  };

  const doc = Object.create(mundo.datos.doc) as Datos["doc"];
  doc.send = ((comando: Parameters<Datos["doc"]["send"]>[0]) => {
    const escribe =
      comando instanceof TransactWriteCommand ||
      comando instanceof PutCommand ||
      comando instanceof UpdateCommand;
    const enviar = () => mundo.datos.doc.send(comando);
    return escribe ? alrededor(enviar) : enviar();
  }) as Datos["doc"]["send"];

  const cortado: Mundo = {
    ...mundo,
    datos: { ...mundo.datos, doc },
    cola: Object.assign(Object.create(mundo.cola) as ColaEnMemoria, {
      enviar: (m: MensajeCola, s: number) => alrededor(() => mundo.cola.enviar(m, s)),
    }),
    proveedor: {
      cobrar: (...a) => alrededor(() => mundo.proveedor.cobrar(...a)),
      reembolsar: (...a) => alrededor(() => mundo.proveedor.reembolsar(...a)),
    },
  };
  return { mundo: cortado, cuenta };
}

/** Todo lo que tiene que quedar igual pase lo que pase por el camino. */
export async function foto({ datos }: Mundo, reservaId: string) {
  const r = (await leerReserva(datos, reservaId))!;
  const eventos = await listarEventos(datos, reservaId);
  return {
    estado: r.estado,
    motivo: r.motivoCancelacion,
    pasos: Object.fromEntries(Object.entries(r.pasos).map(([p, v]) => [p, v.estado])),
    auditada: r.auditada ?? false,
    activa: r.activa !== undefined,
    cobros: (await listarCobros(datos, reservaId)).map((c) => c.estado),
    movimientos: (await listarMovimientos(datos, reservaId)).map((m) => m.tipo).sort(),
    cupos: (await leerSesion(datos, r.sesionId))!.cuposDisponibles,
    eventos: eventos
      .map((e) => e.codigo)
      .filter((c) => !SIN_ESTADO.includes(c))
      .sort(),
  };
}

/** Lo que sumó el contador desde que se llamó. */
export async function midiendoContador(datos: Datos) {
  const antes = await leerContador(datos);
  return async () => {
    const despues = await leerContador(datos);
    return {
      reservas: despues.reservas - antes.reservas,
      ataques: despues.ataques - antes.ataques,
      cobrosDobles: despues.cobrosDobles - antes.cobrosDobles,
      reservasPerdidas: despues.reservasPerdidas - antes.reservasPerdidas,
    };
  };
}
