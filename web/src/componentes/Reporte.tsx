import { elegirMensaje, type CodigoMensaje } from "@intenta-romperlo/compartido";
import type { Vista } from "../api/cliente.ts";
import type { Resultado } from "../logica/comparacion.ts";
import { mensajeDe } from "../logica/mensaje.ts";
import type { Textos } from "../textos/tipos.ts";
import { Boton } from "./Boton.tsx";
import { BotonAvisos } from "./BotonAvisos.tsx";
import { Comparacion } from "./Comparacion.tsx";

const MALOS: CodigoMensaje[] = ["DINERO_SIN_DEVOLVER", "COBRO_REPETIDO", "AVISO_PERDIDO"];

interface Props {
  t: Textos;
  vista: Vista;
  lados: [Resultado, Resultado] | null;
  avisoFallo: boolean;
  encendiendo: boolean;
  /** Sin cupos o sin sesión no se ofrece reservar otra vez. */
  puedeReservar: boolean;
  alEncender: () => void;
  alRepetir: (defensas: boolean) => void;
  alReservar: () => void;
}

export function Reporte(props: Props) {
  const { t, vista, lados, puedeReservar } = props;
  const { reserva, reporte } = vista;
  const mensaje = elegirMensaje(reserva, reporte!);
  const enEspera = mensaje === "CONFIRMADA_AVISO_EN_ESPERA";
  const tono = MALOS.includes(mensaje) ? "mal" : enEspera ? "espera" : "ok";
  const conSabotajes = reserva.sabotajes.length > 0;
  return (
    <div className="reporte" data-tono={tono}>
      <p className="dicho">{mensajeDe(t, vista)}</p>
      {!reporte!.defensas && <p className="mt-2.5 max-w-[62ch] text-tenue">{t.notaSin}</p>}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {reserva.pasos.aviso.estado === "EN_ESPERA" && (
          <BotonAvisos
            t={t}
            fallo={props.avisoFallo}
            encendiendo={props.encendiendo}
            alPulsar={props.alEncender}
          />
        )}
        {puedeReservar && conSabotajes && !reserva.defensas && (
          <Boton alPulsar={() => props.alRepetir(true)}>{t.repetirConDefensas}</Boton>
        )}
        {puedeReservar && conSabotajes && reserva.defensas && (
          <Boton claro={enEspera} alPulsar={() => props.alRepetir(false)}>
            {t.verSinDefensas}
          </Boton>
        )}
        {puedeReservar && !conSabotajes && (
          <Boton claro alPulsar={props.alReservar}>
            {t.otraVez}
          </Boton>
        )}
      </div>
      {lados && <Comparacion t={t} lados={lados} />}
    </div>
  );
}
