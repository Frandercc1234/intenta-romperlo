export type Idioma = "es" | "en";

const valido = (texto: string | null): texto is Idioma => texto === "es" || texto === "en";

/** Manda el parámetro de la URL, después lo guardado y, sin nada, inglés. */
export function elegirIdioma(parametro: string | null, guardado: string | null): Idioma {
  return [parametro, guardado].find(valido) ?? "en";
}
