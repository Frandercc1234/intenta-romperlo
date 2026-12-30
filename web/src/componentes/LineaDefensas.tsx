const TRAZOS = {
  con: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4",
  sin: "M12 4l9 16H3z M12 10v4 M12 17v.5",
};

/** Siempre ocupa su lugar, para que el botón principal no se mueva. */
export function LineaDefensas({ texto, sin }: { texto: string; sin: boolean }) {
  return (
    <p className={`modo ${sin ? "text-rojo" : "text-verde"}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={sin ? TRAZOS.sin : TRAZOS.con} />
      </svg>
      {texto}
    </p>
  );
}
