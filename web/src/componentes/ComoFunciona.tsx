import type { Textos } from "../textos/tipos.ts";

export function ComoFunciona({ t }: { t: Textos }) {
  return (
    <section className="border-t-2 border-tinta pt-12 pb-14">
      <div className="ancho">
        <h2 className="text-[clamp(28px,3.4vw,42px)]">{t.como.titulo}</h2>
        <div className="mt-6.5 grid gap-7 tab:grid-cols-3 tab:gap-10">
          {t.como.defensas.map(({ titulo, texto }) => (
            <div key={titulo}>
              <h3 className="mb-2 text-xl">{titulo}</h3>
              <p className="max-w-[46ch]">{texto}</p>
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
