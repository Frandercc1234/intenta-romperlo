/**
 * La región queda siempre en la página para que el lector de pantalla anuncie cada cambio. Cuando
 * sale el reporte, lo anuncia sin repetirlo a la vista.
 */
export function Frase({ texto, anuncio }: { texto: string; anuncio: string }) {
  return (
    <p className={`frase ${texto ? "" : "frase-vacia"}`} aria-live="polite">
      {texto || <span className="sr-only">{anuncio}</span>}
    </p>
  );
}
