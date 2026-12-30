import { useCallback, useEffect, useRef, useState } from "react";
import type { Api, Sesion } from "../api/cliente.ts";
import { abrirSesion, sesionNueva } from "../logica/sesion.ts";

const almacen = () => sessionStorage;
const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

export function useSesion(api: Api) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [pausa, setPausa] = useState(false);
  // StrictMode monta dos veces: con la promesa guardada se crea una sola sesión.
  const abriendo = useRef<Promise<Sesion | null>>(null);

  useEffect(() => {
    abriendo.current ??= abrirSesion(api, almacen, esperar);
    void abriendo.current.then((abierta) => (abierta ? setSesion(abierta) : setPausa(true)));
  }, [api]);

  const renovar = useCallback(async () => {
    const nueva = await sesionNueva(api, almacen);
    setSesion(nueva);
    return nueva.sesionId;
  }, [api]);

  /** Vuelve a leer los cupos. Si falla, quedan los que había. */
  const actualizar = useCallback(
    (sesionId: string) => {
      api.leerSesion(sesionId).then(
        // Si mientras tanto se empezó de cero, esta lectura es de la sesión anterior.
        (leida) => setSesion((actual) => (actual?.sesionId === sesionId ? leida : actual)),
        () => {},
      );
    },
    [api],
  );

  return { sesion, pausa, renovar, actualizar };
}
