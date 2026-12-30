import { z } from "zod";
import { PASOS_MENSAJE, SABOTAJES } from "./codigos.ts";

export const id = z.uuidv4();
export const claveIdempotencia = z.uuid();

export const crearReserva = z.strictObject({
  sesionId: id,
  sabotajes: z
    .array(z.enum(SABOTAJES))
    .refine((lista) => new Set(lista).size === lista.length, "sabotaje repetido"),
  defensas: z.boolean().default(true),
  prueba: z.boolean().default(false),
});

export const mensajeCola = z.strictObject({
  reservaId: id,
  paso: z.enum(PASOS_MENSAJE),
  intento: z.int().min(1),
});

export type CrearReserva = z.infer<typeof crearReserva>;
export type MensajeCola = z.infer<typeof mensajeCola>;
