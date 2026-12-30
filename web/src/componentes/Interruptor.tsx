interface Props {
  nombre: string;
  que: string;
  marcado: boolean;
  ocupado: boolean;
  peligro?: boolean;
  alCambiar: () => void;
}

export function Interruptor({ nombre, que, marcado, ocupado, peligro, alCambiar }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={marcado}
      aria-disabled={ocupado || undefined}
      className={`llave ${peligro ? "llave-peligro" : ""}`}
      onClick={() => !ocupado && alCambiar()}
    >
      <span>
        <b className="block text-[17px] leading-tight font-bold">{nombre}</b>
        <span className="mt-1 block text-[15px] leading-snug text-tenue">{que}</span>
      </span>
      <span className="palanca" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}
