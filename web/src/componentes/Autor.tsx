import type { Textos } from "../textos/tipos.ts";
import { EnlaceExterno } from "./EnlaceExterno.tsx";

const LINKEDIN = "https://www.linkedin.com/in/frander-centeno-6a1982323/";

/** Quién lo hizo. Texto normal bajo el reporte: no compite con sus botones. */
export function Autor({ t }: { t: Textos }) {
  return (
    <div className="autor">
      <p>{t.autor.texto}</p>
      <div className="flex flex-wrap gap-x-5.5">
        <EnlaceExterno href={t.autor.urlCv} aviso={t.otraPestana}>
          {t.autor.cv}
        </EnlaceExterno>
        <EnlaceExterno href={LINKEDIN} aviso={t.otraPestana}>
          LinkedIn
        </EnlaceExterno>
      </div>
    </div>
  );
}
