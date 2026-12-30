import type { EstadoVisible } from "../logica/vista.ts";

const TRAZOS: Record<EstadoVisible, string> = {
  pend: "",
  curso: "M12 7v5l3 2",
  ok: "M5 13l4 4L19 7",
  mal: "M6 6l12 12M18 6L6 18",
  espera: "M9 6v12M15 6v12",
  deshecho: "M9 7L4 12l5 5M4 12h16",
};

export function Icono({ estado }: { estado: EstadoVisible }) {
  return (
    <span className="ico">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={TRAZOS[estado]} />
      </svg>
    </span>
  );
}
