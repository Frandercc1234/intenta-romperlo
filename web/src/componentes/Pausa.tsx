import { useEffect, useId, useRef, type ReactNode } from "react";
import { VideoRespaldo } from "./VideoRespaldo.tsx";

interface Props {
  titulo: string;
  texto: string;
  video: { nombre: string; texto: string };
  /** La pausa llegó tras una pulsación: el botón desapareció y el foco viene aquí. */
  enfocar: boolean;
  children?: ReactNode;
}

export function Pausa({ titulo, texto, video, enfocar, children }: Props) {
  const explicacion = useId();
  const encabezado = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (enfocar) encabezado.current?.focus();
  }, [enfocar]);
  return (
    <div className="ancho pt-10 pb-16">
      <h2 ref={encabezado} tabIndex={-1} aria-describedby={explicacion} className="text-[34px]">
        {titulo}
      </h2>
      <p id={explicacion} className="mt-2.5 max-w-[60ch]">
        {texto}
      </p>
      <VideoRespaldo {...video} />
      {children}
    </div>
  );
}
