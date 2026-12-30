import { claveReserva } from "./claves.ts";

/** Atributos por su ruta, por ejemplo `pasos.cobro.estado`. */
type Valores = Record<string, unknown>;

export interface Cambio {
  poner: Valores;
  quitar?: string[];
  /** Solo si cada atributo vale esto. */
  si?: Valores;
  /** Solo si cada atributo es menor que esto. */
  siMenor?: Valores;
  /** Solo si el atributo no existe. */
  siFalta?: string;
}

/** El elemento de transacción que cambia una reserva con sus condiciones. */
export function cambioReserva(tabla: string, reservaId: string, cambio: Cambio) {
  const { poner, quitar = [], si = {}, siMenor = {}, siFalta } = cambio;
  const nombres: Record<string, string> = {};
  const valores: Valores = {};

  const ruta = (atributo: string) =>
    atributo
      .split(".")
      .map((parte) => {
        nombres[`#${parte}`] = parte;
        return `#${parte}`;
      })
      .join(".");
  const valor = (v: unknown) => {
    const nombre = `:v${Object.keys(valores).length}`;
    valores[nombre] = v;
    return nombre;
  };
  const comparar = (grupo: Valores, con: string) =>
    Object.entries(grupo).map(([a, v]) => `${ruta(a)} ${con} ${valor(v)}`);

  const asignaciones = comparar(poner, "=");
  // Una reserva que el TTL ya borró no se vuelve a crear.
  const condiciones = ["attribute_exists(PK)", ...comparar(si, "="), ...comparar(siMenor, "<")];
  if (siFalta) condiciones.push(`attribute_not_exists(${ruta(siFalta)})`);
  const borrar = quitar.length ? ` REMOVE ${quitar.map(ruta).join(", ")}` : "";

  return {
    Update: {
      TableName: tabla,
      Key: claveReserva(reservaId),
      UpdateExpression: `SET ${asignaciones.join(", ")}${borrar}`,
      ConditionExpression: condiciones.join(" AND "),
      ExpressionAttributeNames: nombres,
      ExpressionAttributeValues: valores,
    },
  };
}
