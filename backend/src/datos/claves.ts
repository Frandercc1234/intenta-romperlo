export const DIA_EN_SEGUNDOS = 24 * 3600;

export const claveSesion = (sesionId: string) => ({ PK: `SES#${sesionId}`, SK: "META" });
export const claveIdempotencia = (sesionId: string, clave: string) => ({
  PK: `SES#${sesionId}`,
  SK: `IDEM#${clave}`,
});
export const claveReserva = (reservaId: string) => ({ PK: `RES#${reservaId}`, SK: "META" });
export const claveLimite = (ahora: Date) => ({
  PK: `LIMITE#${ahora.toISOString().slice(0, 10)}`,
  SK: "META",
});

/** La clave de un cobro es `<reservaId>:cobro` o `<reservaId>:cobro:<uuid>`. */
export const reservaDeCobro = (clave: string) => clave.split(":")[0]!;
export const claveCobro = (clave: string) => ({
  PK: `RES#${reservaDeCobro(clave)}`,
  SK: `COBRO#${clave}`,
});

/** Valor del atributo TTL, en segundos Unix. */
export const expiraEn = (ahora: Date, segundos = DIA_EN_SEGUNDOS) =>
  Math.floor(ahora.getTime() / 1000) + segundos;
