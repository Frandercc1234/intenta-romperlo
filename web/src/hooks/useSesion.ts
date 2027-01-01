import { useCallback, useEffect, useRef, useState } from "react";
import type { Api, Sesion } from "../api/cliente.ts";
import { esperar } from "../logica/esperar.ts";
import { abrirSesion, sesionNueva } from "../logica/sesion.ts";

const almacen = () => sessionStorage;

export function useSesion(api: Api) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  // De dónde salió la pausa: al cargar, o tras una pulsación con la web ya abierta.
  const [pausa, setPausa] = useState<null | "carga" | "accion">(null);
  // StrictMode monta dos veces: con la promesa guardada se crea una sola sesión.
  const abriendo = useRef<Promise<Sesion | null>>(null);

  useEffect(() => {
    abriendo.current ??= abrirSesion(api, almacen, esperar);
    void abriendo.current.then((abierta) => (abierta ? setSesion(abierta) : setPausa("carga")));
  }, [api]);

  const renovar = useCallback(async () => {
    const nueva = await sesionNueva(api, almacen);
    setSesion(nueva);
    return nueva.sesionId;
  }, [api]);

  /** Vuelve a leer los cupos. Si falla, quedan los que había. */
  const pedidas = useRef(0);
  const aplicada = useRef(0);
  const actualizar = useCallback(
    (sesionId: string) => {
      const mia = ++pedidas.current;
      api.leerSesion(sesionId).then(
        (leida) => {
          // Una atrasada no pisa a una más nueva ya aplicada, ni a la sesión que la reemplazó.
          if (mia < aplicada.current) return;
          aplicada.current = mia;
          setSesion((actual) => (actual?.sesionId === sesionId ? leida : actual));
        },
        () => {},
      );
    },
    [api],
  );

  const pausar = useCallback(() => setPausa("accion"), []);

  return { sesion, pausa, pausar, renovar, actualizar };
}
