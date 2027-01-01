import type { Sabotaje } from "@intenta-romperlo/compartido";
import { useState } from "react";
import { leerAtaque } from "../logica/ataque.ts";
import { useFocoCercano } from "../hooks/useFocoCercano.ts";
import type { useReserva } from "../hooks/useReserva.ts";
import { comparables } from "../logica/comparacion.ts";
import { fraseDe } from "../logica/frase.ts";
import { mensajeDe } from "../logica/mensaje.ts";
import { comprobantes, recorrido } from "../logica/vista.ts";
import type { Textos } from "../textos/tipos.ts";
import { Autor } from "./Autor.tsx";
import { Aviso } from "./Aviso.tsx";
import { Comprobantes } from "./Comprobantes.tsx";
import { Frase } from "./Frase.tsx";
import { PanelSabotaje } from "./PanelSabotaje.tsx";
import { Recorrido } from "./Recorrido.tsx";
import { Registro } from "./Registro.tsx";
import { Reporte } from "./Reporte.tsx";

interface Props {
  t: Textos;
  reserva: ReturnType<typeof useReserva>;
  haySesion: boolean;
  cupos: number | undefined;
  renovando: boolean;
  huboReporte: boolean;
  empezarDeCero: () => void;
}

/** El panel de sabotaje y, al lado, lo que va pasando con la reserva. */
export function Tablero(props: Props) {
  const { t, reserva, haySesion, cupos, renovando, huboReporte, empezarDeCero } = props;
  // El enlace solo prepara el panel; reservar sigue siendo una pulsación.
  const [enlace] = useState(() => leerAtaque(location.search));
  const [elegidos, setElegidos] = useState<Sabotaje[]>(enlace.sabotajes ?? ["DOBLE_CLIC"]);
  const [sinDefensas, setSinDefensas] = useState(enlace.sinDefensas);
  const foco = useFocoCercano();
  const { vista, fase, ocupado, resultados } = reserva;
  // Hasta la primera respuesta de la consulta, la reserva sigue «enviándose» para la pantalla.
  const pausada = reserva.problema === "pausada";
  const sinVista = !vista && !pausada && (fase === "enviando" || fase === "siguiendo");
  const sinCupos = cupos === 0 && !ocupado;
  const problema = reserva.problema ?? (sinCupos ? "cupos" : null);
  const preparado = enlace.sabotajes !== null || enlace.sinDefensas;
  // Con un aviso a la vista, o sin sabotajes, no invita a pulsar «Reservar y atacar».
  const listo = preparado && elegidos.length > 0 && !problema;
  const acciones = {
    red: reintentar,
    limite: empezarDeCero,
    cupos: empezarDeCero,
    lento: reserva.seguirConsultando,
    pausada: reserva.seguirConsultando,
  };

  function reintentar() {
    const pedido = reserva.reintentar();
    if (!pedido) return;
    setElegidos(pedido.sabotajes);
    setSinDefensas(!pedido.defensas);
  }

  function mirar() {
    if (!matchMedia("(max-width: 899px)").matches) return;
    foco.ref.current?.scrollIntoView();
  }

  function reservar() {
    reserva.reservar(elegidos, !sinDefensas);
    mirar();
  }

  /** El mismo ataque que dio el reporte, con o sin defensas. */
  function repetir(defensas: boolean) {
    setElegidos(vista!.reserva.sabotajes);
    setSinDefensas(!defensas);
    reserva.repetir(defensas);
    mirar();
  }

  return (
    <div className="ancho grid gap-7 pt-7 pb-14 tab:grid-cols-[minmax(320px,400px)_1fr] tab:items-start tab:gap-10 tab:pt-5.5">
      <PanelSabotaje
        t={t}
        elegidos={elegidos}
        sinDefensas={sinDefensas}
        ocupado={ocupado}
        bloqueado={!haySesion || sinCupos || problema === "limite" || pausada}
        cupos={cupos}
        alCambiar={setElegidos}
        alCambiarDefensas={() => setSinDefensas((v) => !v)}
        alReservar={reservar}
      />
      <section {...foco} className="min-w-0" aria-labelledby="h-mira">
        <h2 id="h-mira">{t.mira}</h2>
        <Recorrido t={t} pasos={recorrido(vista, sinVista, pausada)} />
        <Frase
          // En pausa y sin ninguna lectura no hay nada que contar.
          texto={pausada && !vista ? "" : fraseDe(t, vista, sinVista, listo, pausada)}
          anuncio={mensajeDe(t, vista)}
        />
        <Comprobantes t={t} cobros={comprobantes(vista)} />
        {problema && problema !== "pausa" && (
          <Aviso
            // Sin ninguna lectura no hay «último estado» del que hablar.
            {...t.problemas[pausada && !vista ? "pausadaSinLeer" : problema]}
            ocupado={renovando}
            alPulsar={acciones[problema]}
          />
        )}
        {vista?.reporte && (
          <Reporte
            t={t}
            vista={vista}
            lados={comparables(resultados)}
            avisoFallo={reserva.avisoFallo}
            encendiendo={reserva.encendiendo}
            puedeReservar={!sinCupos && problema !== "limite" && !pausada && !ocupado}
            alEncender={reserva.encenderAvisos}
            alRepetir={repetir}
            alReservar={reservar}
          />
        )}
        {huboReporte && <Autor t={t} />}
        {vista && <Registro t={t} eventos={vista.eventos} />}
      </section>
    </div>
  );
}
