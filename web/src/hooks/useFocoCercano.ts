import { useLayoutEffect, useRef, type MouseEvent } from "react";

/**
 * Si el botón que se pulsó desaparece al actualizarse la pantalla, el foco pasa al contenedor en
 * vez de volver al inicio de la página.
 */
export function useFocoCercano() {
  const contenedor = useRef<HTMLElement>(null);
  const pulsado = useRef<Element | null>(null);

  useLayoutEffect(() => {
    if (!pulsado.current || pulsado.current.isConnected) return;
    pulsado.current = null;
    if (document.activeElement === document.body) contenedor.current?.focus();
  });

  return {
    ref: contenedor,
    tabIndex: -1,
    onClickCapture: (evento: MouseEvent) => {
      pulsado.current = (evento.target as Element).closest("button");
    },
  };
}
