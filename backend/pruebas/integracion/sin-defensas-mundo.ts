/** Lo que las pruebas sin defensas agregan al mundo de la parte A, sin cambiarlo. */
import { randomUUID } from "node:crypto";
import type { Sabotaje } from "@intenta-romperlo/compartido";
import { crearReserva } from "../../src/datos/reservas.ts";
import { crearSesion } from "../../src/datos/sesiones.ts";
import { mensaje, type Mundo } from "./mundo.ts";

/** Como `reservar`, pero con las defensas apagadas. */
export async function reservarSinDefensas(
  mundo: Mundo,
  { sabotajes = [], sesionId }: { sabotajes?: Sabotaje[]; sesionId?: string } = {},
) {
  const sesion = sesionId ?? (await crearSesion(mundo.datos)).sesionId;
  const nueva = {
    sesionId: sesion,
    clave: randomUUID(),
    sabotajes,
    defensas: false,
    prueba: false,
  };
  let reservaId = "";
  for (let i = 0; i < (sabotajes.includes("DOBLE_CLIC") ? 2 : 1); i++) {
    const creada = await crearReserva(mundo.datos, nueva);
    if (!creada.ok) throw new Error(creada.error);
    reservaId = creada.reserva.reservaId;
    await mundo.cola.enviar(mensaje(reservaId, "cupo"), 0);
  }
  return { reservaId, sesionId: sesion };
}
