import { hora } from "../logica/hora.ts";
import type { Comprobante } from "../logica/vista.ts";
import type { Textos } from "../textos/tipos.ts";

export function Vale({ t, cobro }: { t: Textos; cobro: Comprobante }) {
  const { numero, monto, fecha, marca } = cobro;
  return (
    <li className="vale" data-marca={marca}>
      <span>{t.comprobante.numero(numero)}</span>
      <strong>US${monto}</strong>
      <span className="hora">{hora(fecha)}</span>
      <span className="marca">{t.comprobante[marca]}</span>
    </li>
  );
}
