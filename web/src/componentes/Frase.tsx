/** La región queda siempre en la página para que el lector de pantalla anuncie cada cambio. */
export function Frase({ texto }: { texto: string }) {
  return (
    <p className={`frase ${texto ? "" : "frase-vacia"}`} aria-live="polite">
      {texto}
    </p>
  );
}
