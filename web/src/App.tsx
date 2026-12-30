import { useEffect, useState } from "react";
import type { Api } from "./api/cliente.ts";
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

export function App({ api }: { api: Api }) {
  const [prueba] = useState(() => new URLSearchParams(location.search).get("prueba") === "1");
  const { idioma, t, cambiar } = useIdioma();
  const { sesion, pausa, renovar, actualizar } = useSesion(api);
  const sesionId = sesion?.sesionId ?? null;
  const reserva = useReserva({ api, sesionId, renovarSesion: renovar, prueba });

  const terminada = useUltima(
    reserva.fase === "terminada" ? reserva.vista?.reserva.reservaId : undefined,
  );
  const contador = useContador(api, terminada);
  useEffect(() => {
    if (terminada && sesionId) actualizar(sesionId);
  }, [terminada, sesionId, actualizar]);

  const [renovando, setRenovando] = useState(false);
  function empezarDeCero() {
    setRenovando(true);
    // Si no se puede crear la sesión, el aviso sigue ahí para volver a intentarlo.
    renovar()
      .then(reserva.limpiar, () => {})
      .finally(() => setRenovando(false));
  }

  return (
    <>
      <Encabezado t={t} idioma={idioma} contador={contador} alCambiarIdioma={cambiar} />
      <main>
        {pausa || reserva.problema === "pausa" ? (
          <Pausa texto={t.pausa} />
        ) : (
          <Tablero
            t={t}
            reserva={reserva}
            haySesion={sesion !== null}
            cupos={sesion?.cuposDisponibles}
            renovando={renovando}
            empezarDeCero={empezarDeCero}
          />
        )}
        <ComoFunciona t={t} />
      </main>
      <Pie t={t} />
    </>
  );
}
