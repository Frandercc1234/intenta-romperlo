import { useEffect, useEffectEvent } from "react";
import type { Api, Vista } from "../api/cliente.ts";
import { terminada } from "../logica/reservas.ts";
import { useVisible } from "./useVisible.ts";

const CADA_MS = 1000;
/** Tras un 429, un 5xx o un error de red. No se muestra: la siguiente suele salir bien. */
const TRAS_ERROR_MS = 2000;
const PLAZO_MS = 60_000;

interface Opciones {
  api: Api;
  /** `null` mientras no haya nada que consultar. */
  reservaId: string | null;
  alRecibir: (vista: Vista) => void;
  alTardar: () => void;
  /** Ante un fallo: `true` si la API está apagada y no tiene sentido seguir. */
  alFallar: (error: unknown) => Promise<boolean>;
  alPausar: () => void;
}

/** Consulta la reserva hasta que termina, mientras la pestaña esté a la vista. */
export function useConsulta({ api, reservaId, alRecibir, alTardar, alFallar, alPausar }: Opciones) {
  const visible = useVisible();
  const recibir = useEffectEvent(alRecibir);
  const tardar = useEffectEvent(alTardar);
  const fallar = useEffectEvent(alFallar);
  const pausar = useEffectEvent(alPausar);

  useEffect(() => {
    if (!reservaId || !visible) return;
    let parada = false;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const parar = () => {
      parada = true;
      clearTimeout(reloj);
      clearTimeout(limite);
    };
    const limite = setTimeout(() => {
      parar();
      tardar();
    }, PLAZO_MS);

    async function consultar() {
      let espera = CADA_MS;
      try {
        const vista = await api.verReserva(reservaId!);
        if (parada) return;
        recibir(vista);
        if (terminada(vista)) return parar();
      } catch (error) {
        const apagada = await fallar(error);
        if (parada) return;
        if (apagada) {
          parar();
          return pausar();
        }
        espera = TRAS_ERROR_MS;
      }
      if (!parada) reloj = setTimeout(consultar, espera);
    }
    void consultar();
    return parar;
  }, [api, reservaId, visible]);
}
