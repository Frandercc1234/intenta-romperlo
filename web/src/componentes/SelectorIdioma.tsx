import type { Idioma } from "../logica/idioma.ts";

interface Props {
  idioma: Idioma;
  etiqueta: string;
  alCambiar: (idioma: Idioma) => void;
}

export function SelectorIdioma({ idioma, etiqueta, alCambiar }: Props) {
  return (
    <div role="group" aria-label={etiqueta} className="selector">
      {(["en", "es"] as const).map((opcion) => (
        <button
          key={opcion}
          type="button"
          lang={opcion}
          aria-pressed={idioma === opcion}
          className="min-h-11 min-w-11 rounded border-2 border-transparent font-semibold aria-pressed:border-tinta"
          onClick={() => alCambiar(opcion)}
        >
          {opcion.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
