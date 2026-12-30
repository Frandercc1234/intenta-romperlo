import type { Textos } from "../textos/tipos.ts";
import { Boton } from "./Boton.tsx";

interface Props {
  t: Textos;
  fallo: boolean;
  encendiendo: boolean;
  alPulsar: () => void;
}

export function BotonAvisos({ t, fallo, encendiendo, alPulsar }: Props) {
  return (
    <Boton ocupado={encendiendo} alPulsar={alPulsar}>
      {fallo ? t.reintentar : t.encender}
    </Boton>
  );
}
