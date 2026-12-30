import type { Contador } from "../api/cliente.ts";
import type { Textos } from "../textos/tipos.ts";

/** Sin respuesta de la API, las cifras quedan como «–»: no se inventa ninguna. */
export function Letrero({ t, contador }: { t: Textos; contador: Contador | null }) {
  const cifra = (n: number | undefined) => n?.toLocaleString("en-US") ?? "–";
  const reservas = contador?.reservas ?? 0;
  const filas = [
    [
      cifra(contador?.ataques),
      t.letrero.ataques(contador?.ataques ?? 0, cifra(contador?.reservas), reservas),
    ],
    [cifra(contador?.cobrosDobles), t.letrero.cobrosDobles(contador?.cobrosDobles ?? 0)],
    [
      cifra(contador?.reservasPerdidas),
      t.letrero.reservasPerdidas(contador?.reservasPerdidas ?? 0),
    ],
  ];
  return (
    <ul className="grid gap-2 self-end rounded border-2 border-tinta bg-papel px-4 py-3.5 tab:mt-11 tab:gap-1.5 tab:px-3.5 tab:py-2.5">
      {filas.map(([numero, texto]) => (
        <li key={texto} className="flex items-center gap-3 font-semibold">
          <span className="placa">{numero}</span>
          {texto}
        </li>
      ))}
    </ul>
  );
}
