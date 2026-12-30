import { PASOS, type MensajeCola, type Paso, type Reserva } from "@intenta-romperlo/compartido";
import { leerReserva, registrarIntento } from "../datos/reservas.ts";
import { ConflictoPersistente } from "../datos/transaccion.ts";
import { ProveedorOcupado } from "../puertos/proveedor-pagos.ts";
import { auditar } from "./auditar.ts";
import { avisar } from "./aviso.ts";
import { cerrar } from "./cerrar.ts";
import { cobrar } from "./cobro.ts";
import { compensar } from "./compensar.ts";
import type { Contexto } from "./contexto.ts";
import { apartarCupo } from "./cupo.ts";
import { enviar, reenviar } from "./envios.ts";
import { confirmarGuia } from "./guia.ts";
import { politicaDe } from "./politica.ts";

/** Si una condición falla porque otro escribió antes, se vuelve a leer. Sobra con unas pocas. */
const MAX_LECTURAS = 5;

type Ejecutar = (contexto: Contexto, reserva: Reserva, mensaje: MensajeCola) => Promise<unknown>;

const EJECUTAR: Record<Paso, Ejecutar> = {
  cupo: apartarCupo,
  cobro: cobrar,
  guia: confirmarGuia,
  aviso: avisar,
};

/** Procesa un mensaje de la cola. SQS puede entregarlo más de una vez. */
export async function procesar(contexto: Contexto, mensaje: MensajeCola): Promise<void> {
  for (let lectura = 0; lectura < MAX_LECTURAS; lectura++) {
    const reserva = await leerReserva(contexto.datos, mensaje.reservaId);
    if (!reserva) return;
    try {
      if ((await avanzar(contexto, reserva, mensaje)) !== "releer") return;
    } catch (error) {
      // Ni el conflicto ni el proveedor ocupado son fallos: se reenvía sin gastar intentos.
      if (error instanceof ConflictoPersistente)
        return reenviar(contexto, reserva, mensaje, 1, error);
      if (error instanceof ProveedorOcupado) return reenviar(contexto, reserva, mensaje, 2, error);
      throw error;
    }
  }
  throw new Error("La reserva cambió demasiadas veces mientras se procesaba");
}

async function avanzar(contexto: Contexto, reserva: Reserva, mensaje: MensajeCola) {
  const { reservaId, paso, intento } = mensaje;
  if (paso === "auditar") return auditar(contexto, reservaId); // Solo llega sin defensas.
  if (reserva.estado === "CANCELADA") return cerrar(contexto, reserva);
  if (reserva.estado === "COMPENSANDO") return compensar(contexto, reserva, mensaje);

  const { estado, intentos } = reserva.pasos[paso];
  const posicion = PASOS.indexOf(paso);
  const cobraOtraVez = paso === "cobro" && politicaDe(reserva).cobraCadaMensaje;
  if (estado === "HECHO" && !cobraOtraVez) {
    const siguiente = PASOS[posicion + 1];
    return siguiente ? enviar(contexto, reservaId, siguiente) : cerrar(contexto, reserva);
  }
  // El aviso ya se dio por agotado, en espera o perdido.
  if (paso === "aviso" && (estado === "EN_ESPERA" || estado === "FALLIDO")) {
    return cerrar(contexto, reserva);
  }
  const anterior = PASOS[posicion - 1];
  if (anterior && reserva.pasos[anterior].estado !== "HECHO") return;

  if (intento > intentos) await registrarIntento(contexto.datos, reservaId, paso, intento);
  return EJECUTAR[paso](contexto, reserva, mensaje);
}
