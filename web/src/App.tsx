import { useEffect, useState } from "react";
import type { Api } from "./api/cliente.ts";
import { Autor } from "./componentes/Autor.tsx";
import { ComoFunciona } from "./componentes/ComoFunciona.tsx";
import { Encabezado } from "./componentes/Encabezado.tsx";
import { Pausa } from "./componentes/Pausa.tsx";
import { Pie } from "./componentes/Pie.tsx";
import { Tablero } from "./componentes/Tablero.tsx";
import { useContador } from "./hooks/useContador.ts";
import { useIdioma } from "./hooks/useIdioma.ts";
import { useReserva } from "./hooks/useReserva.ts";
import { useSesion } from "./hooks/useSesion.ts";
import { useUltima } from "./hooks/useUltima.ts";
import { apagada, sinRespuesta } from "./logica/apagada.ts";
import { esperar } from "./logica/esperar.ts";

export function App({ api }: { api: Api }) {
  const [prueba] = useState(() => new URLSearchParams(location.search).get("prueba") === "1");
  const { idioma, t, cambiar } = useIdioma();
  const { sesion, pausa, pausar, renovar, actualizar } = useSesion(api);
  const sesionId = sesion?.sesionId ?? null;
  const reserva = useReserva({ api, sesionId, renovarSesion: renovar, prueba });

  const final = reserva.fase === "terminada" ? reserva.vista?.reserva.reservaId : undefined;
  // Encender avisos sigue la misma reserva: con el último id no se vuelve a leer.
  const terminada = useUltima(final);
  const contador = useContador(api, terminada);
  const pasoCupo = reserva.vista?.reserva.pasos.cupo.estado;
  useEffect(() => {
    const cambio = pasoCupo !== undefined && pasoCupo !== "PENDIENTE";
    if (sesionId && (cambio || terminada)) actualizar(sesionId);
  }, [pasoCupo, terminada, sesionId, actualizar]);
  const pausado = pausa !== null || reserva.problema === "pausa";
  // Desde el primer reporte, quién lo hizo se queda, también si después llega la pausa.
  const huboReporte = useUltima(reserva.vista?.reporte ? true : undefined) ?? false;

  const [renovando, setRenovando] = useState(false);
  function empezarDeCero() {
    setRenovando(true);
    // Si no se puede crear la sesión, el aviso sigue ahí para volver a intentarlo.
    renovar()
      .then(reserva.limpiar, async (error: unknown) => {
        if (sesionId && sinRespuesta(error) && (await apagada(api, sesionId, esperar))) pausar();
      })
      .finally(() => setRenovando(false));
  }

  return (
    <>
      <Encabezado
        t={t}
        idioma={idioma}
        contador={contador}
        sinLetrero={pausado && !contador}
        alCambiarIdioma={cambiar}
      />
      <main>
        {pausado ? (
          <Pausa {...t.pausa} enfocar={pausa === "accion" || reserva.problema === "pausa"}>
            {huboReporte && <Autor t={t} />}
          </Pausa>
        ) : (
          <Tablero
            t={t}
            reserva={reserva}
            haySesion={sesion !== null}
            cupos={sesion?.cuposDisponibles}
            renovando={renovando}
            huboReporte={huboReporte}
            empezarDeCero={empezarDeCero}
          />
        )}
        <ComoFunciona t={t} />
      </main>
      <Pie t={t} />
    </>
  );
}
