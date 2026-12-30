import { Boton } from "./Boton.tsx";

interface Props {
  texto: string;
  boton: string;
  ocupado: boolean;
  alPulsar: () => void;
}

/** Cuando el sistema falla o hay un límite, la web lo dice y ofrece qué hacer. */
export function Aviso({ texto, boton, ocupado, alPulsar }: Props) {
  return (
    <div className="reporte" data-tono="espera" role="alert">
      <p className="dicho">{texto}</p>
      <div className="mt-4">
        <Boton ocupado={ocupado} alPulsar={alPulsar}>
          {boton}
        </Boton>
      </div>
    </div>
  );
}
