import type { Comprobante } from "../logica/vista.ts";
import type { Textos } from "../textos/tipos.ts";
import { Vale } from "./Vale.tsx";

export function Comprobantes({ t, cobros }: { t: Textos; cobros: Comprobante[] }) {
  return (
    <div className="mt-3.5 rounded bg-gris px-4 pt-3.5 pb-4.5">
      <h3 className="text-base font-bold">{t.banco}</h3>
      {cobros.length ? (
        <ul className="vales">
          {cobros.map((cobro) => (
            <Vale key={cobro.numero} t={t} cobro={cobro} />
          ))}
        </ul>
      ) : (
        <p className="vales text-tenue">{t.sinCobros}</p>
      )}
    </div>
  );
}
