import type { Contador } from "../api/cliente.ts";
import type { Idioma } from "../logica/idioma.ts";
import type { Textos } from "../textos/tipos.ts";
import { Letrero } from "./Letrero.tsx";
import { SelectorIdioma } from "./SelectorIdioma.tsx";

interface Props {
  t: Textos;
  idioma: Idioma;
  contador: Contador | null;
  /** En pausa y sin cifras, el letrero no se muestra. */
  sinLetrero: boolean;
  alCambiarIdioma: (idioma: Idioma) => void;
}

export function Encabezado({ t, idioma, contador, sinLetrero, alCambiarIdioma }: Props) {
  return (
    <header className="relative border-b-2 border-tinta bg-amarillo">
      <div className="ancho grid gap-5 pt-4.5 pb-6 tab:grid-cols-[1fr_auto] tab:items-center tab:gap-x-10 tab:pb-5">
        <SelectorIdioma idioma={idioma} etiqueta={t.idioma} alCambiar={alCambiarIdioma} />
        <div>
          <h1 className="titulo">{t.titulo}</h1>
          <p className="mt-3 max-w-[60ch] text-[clamp(18px,1.6vw,21px)] font-medium">{t.frase}</p>
        </div>
        {!sinLetrero && <Letrero t={t} contador={contador} />}
      </div>
    </header>
  );
}
