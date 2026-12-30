import { useEffect, useRef, useState } from "react";
import type { Api, Contador } from "../api/cliente.ts";

/** Las cifras del encabezado: al cargar y cada vez que termina una reserva. */
export function useContador(api: Api, ultimaTerminada: string | undefined) {
  const [contador, setContador] = useState<Contador | null>(null);
  const pedidas = useRef(0);
  const aplicada = useRef(0);
  useEffect(() => {
    const mia = ++pedidas.current;
    api.contador().then(
      (leido) => {
        // Una respuesta atrasada no pisa a una más nueva.
        if (mia < aplicada.current) return;
        aplicada.current = mia;
        setContador(leido);
      },
      () => {},
    );
  }, [api, ultimaTerminada]);
  return contador;
}
