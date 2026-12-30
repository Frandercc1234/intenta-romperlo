import type { Evento } from "@intenta-romperlo/compartido";
import { hora } from "../logica/hora.ts";
import type { Textos } from "../textos/tipos.ts";

export function Registro({ t, eventos }: { t: Textos; eventos: Evento[] }) {
  return (
    <details className="registro">
      <summary>{t.registro}</summary>
      <ol tabIndex={0}>
        {eventos.toReversed().map((evento, i) => (
          <li key={eventos.length - i}>
            <time dateTime={evento.fecha}>{hora(evento.fecha)}</time>
            <span>{t.eventos[evento.codigo](evento.intento ?? 1)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
