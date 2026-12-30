/** Hasta que exista el video de respaldo, solo el texto. */
export function Pausa({ texto }: { texto: string }) {
  return (
    <div className="ancho max-w-190 pt-10 pb-16">
      <h2 className="text-[34px]">{texto}</h2>
    </div>
  );
}
