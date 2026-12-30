import { useEffect, useState } from "react";
import type { Api, Contador } from "../api/cliente.ts";

/** Las cifras del encabezado: al cargar y cada vez que termina una reserva. */
export function useContador(api: Api, ultimaTerminada: string | undefined) {
  const [contador, setContador] = useState<Contador | null>(null);
  useEffect(() => {
    api.contador().then(setContador, () => {});
  }, [api, ultimaTerminada]);
  return contador;
}
