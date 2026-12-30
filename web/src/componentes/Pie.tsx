import type { Textos } from "../textos/tipos.ts";
import { EnlaceExterno } from "./EnlaceExterno.tsx";

export function Pie({ t }: { t: Textos }) {
  const enlaces = [
    [t.pie.codigo, "https://github.com/Frandercc1234/intenta-romperlo"],
    [t.pie.portafolio, "https://frandercenteno.vercel.app"],
    ["LinkedIn", "https://www.linkedin.com/in/frander-centeno-6a1982323/"],
  ];
  return (
    <footer className="bg-tinta py-7 text-papel">
      <div className="ancho flex flex-wrap justify-between gap-x-7 gap-y-3">
        <p className="max-w-[52ch]">{t.pie.legal}</p>
        <nav className="flex flex-wrap gap-x-5.5 gap-y-1">
          {enlaces.map(([nombre, url]) => (
            <EnlaceExterno key={url} href={url!} aviso={t.otraPestana}>
              {nombre}
            </EnlaceExterno>
          ))}
        </nav>
      </div>
    </footer>
  );
}
