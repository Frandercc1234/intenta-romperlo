import { useId } from "react";

/** Grabado sobre la demo publicada. No se descarga hasta que alguien lo reproduce. */
export function VideoRespaldo({ nombre, texto }: { nombre: string; texto: string }) {
  const descripcion = useId();
  return (
    <figure className="mt-6 w-full max-w-[340px]">
      <video
        poster="/demo.jpg"
        width={780}
        height={1560}
        preload="none"
        controls
        playsInline
        muted
        aria-label={nombre}
        aria-describedby={descripcion}
        className="h-auto w-full rounded border-2 border-tinta"
      >
        <source src="/demo.webm" type="video/webm" />
        <source src="/demo.mp4" type="video/mp4" />
      </video>
      <figcaption id={descripcion} className="mt-2.5 text-tenue">
        {texto}
      </figcaption>
    </figure>
  );
}
