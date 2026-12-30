/** Hora local, de 24 horas. */
export const hora = (fecha: string) =>
  new Date(fecha).toLocaleTimeString("es-CR", { hour12: false });
