import { useId } from "react";
import { CODIGO_DEFENSAS } from "../logica/codigo.ts";
import type { Textos } from "../textos/tipos.ts";
import { EnlaceExterno } from "./EnlaceExterno.tsx";

export function ComoFunciona({ t }: { t: Textos }) {
  const id = useId();
  return (
    <section className="border-t-2 border-tinta pt-12 pb-14">
      <div className="ancho">
        <h2 className="text-[clamp(28px,3.4vw,42px)]">{t.como.titulo}</h2>
        <div className="mt-6.5 grid gap-7 tab:grid-cols-3 tab:gap-10">
          {t.como.defensas.map(({ titulo, texto }, i) => (
            <div key={titulo} className="flex flex-col">
              <h3 id={`${id}-${i}`} className="mb-2 text-xl">
                {titulo}
              </h3>
              <p className="max-w-[46ch]">{texto}</p>
              {/* Abajo de la columna, para que los tres pares queden alineados. */}
              <div className="mt-auto flex flex-wrap gap-x-5.5 pt-1">
                <EnlaceExterno
                  href={CODIGO_DEFENSAS[i]!.codigo}
                  aviso={t.otraPestana}
                  describe={`${id}-${i}`}
                >
                  {t.verCodigo}
                </EnlaceExterno>
                <EnlaceExterno
                  href={CODIGO_DEFENSAS[i]!.prueba}
                  aviso={t.otraPestana}
                  describe={`${id}-${i}`}
                >
                  {t.verPrueba}
                </EnlaceExterno>
              </div>
            </div>
          ))}
        </div>
        <ol className="ruta">
          {t.como.ruta.map(({ nombre, con }) => (
            <li key={nombre}>
              <b className="block font-bold">{nombre}</b>
              <span className="text-[15px] text-tenue">{con}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
