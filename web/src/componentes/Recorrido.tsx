import type { PasoVisible } from "../logica/vista.ts";
import type { Textos } from "../textos/tipos.ts";
import { Icono } from "./Icono.tsx";

export function Recorrido({ t, pasos }: { t: Textos; pasos: PasoVisible[] }) {
  return (
    <ol className="via">
      {pasos.map(({ paso, estado, intento }) => (
        <li key={paso} data-estado={estado}>
          <Icono estado={estado} />
          <b className="text-[17px] font-bold">{t.pasos[paso]}</b>
          <span className="estado">{intento ? t.intento(intento) : t.estadoPaso[estado]}</span>
        </li>
      ))}
    </ol>
  );
}
