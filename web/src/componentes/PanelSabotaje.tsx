import { SABOTAJES, type Sabotaje } from "@intenta-romperlo/compartido";
import type { Textos } from "../textos/tipos.ts";
import { Boton } from "./Boton.tsx";
import { Interruptor } from "./Interruptor.tsx";
import { LineaDefensas } from "./LineaDefensas.tsx";

interface Props {
  t: Textos;
  elegidos: Sabotaje[];
  sinDefensas: boolean;
  /** Los interruptores no cambian con una reserva en curso. */
  ocupado: boolean;
  /** Sin sesión, sin cupos o sin intentos no se puede reservar. */
  bloqueado: boolean;
  cupos: number | undefined;
  alCambiar: (elegidos: Sabotaje[]) => void;
  alCambiarDefensas: () => void;
  alReservar: () => void;
}

export function PanelSabotaje(props: Props) {
  const { t, elegidos, sinDefensas, ocupado, cupos } = props;
  const alternar = (s: Sabotaje) =>
    props.alCambiar(
      elegidos.includes(s) ? elegidos.filter((otro) => otro !== s) : [...elegidos, s],
    );
  return (
    <section className={`franjas ${sinDefensas ? "franjas-rojas" : ""}`} aria-labelledby="h-sab">
      <div className="rounded-sm border-2 border-tinta bg-papel px-4 pt-4.5 pb-4">
        <h2 id="h-sab">{t.elige}</h2>
        {SABOTAJES.map((s) => (
          <Interruptor
            key={s}
            {...t.sabotajes[s]}
            marcado={elegidos.includes(s)}
            ocupado={ocupado}
            alCambiar={() => alternar(s)}
          />
        ))}
        <Interruptor
          nombre={t.quitar}
          que={t.quitarQue}
          marcado={sinDefensas}
          ocupado={ocupado}
          peligro
          alCambiar={props.alCambiarDefensas}
        />
        <LineaDefensas texto={sinDefensas ? t.sinDefensas : t.conDefensas} sin={sinDefensas} />
        <Boton ancho ocupado={ocupado || props.bloqueado} alPulsar={props.alReservar}>
          {ocupado ? t.reservando : elegidos.length ? t.atacar : t.sinAtacar}
        </Boton>
        <p className="pie-cupos">
          <span>{cupos === undefined ? "" : t.cupos(cupos)}</span>
          <span>{t.tour}</span>
        </p>
      </div>
    </section>
  );
}
