import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
  alPulsar: () => void;
  ocupado?: boolean;
  claro?: boolean;
  ancho?: boolean;
}

/** Ocupado usa `aria-disabled` y no `disabled`, para no perder el foco. */
export function Boton({ children, alPulsar, ocupado, claro, ancho }: Props) {
  return (
    <button
      type="button"
      className={`boton ${claro ? "boton-claro" : ""} ${ancho ? "w-full text-lg min-h-13.5" : ""}`}
      aria-disabled={ocupado || undefined}
      onClick={() => !ocupado && alPulsar()}
    >
      {children}
    </button>
  );
}
