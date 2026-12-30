import type { Resultado } from "../logica/comparacion.ts";
import type { Textos } from "../textos/tipos.ts";

const color = (malo: boolean) => (malo ? "text-rojo" : "");

export function Comparacion({ t, lados }: { t: Textos; lados: [Resultado, Resultado] }) {
  const c = t.comparacion;
  const filas = [
    {
      nombre: c.cobros,
      celda: (r: Resultado) => (
        <b className={`cifra ${color(r.cobros > 1 || r.reserva === "perdida")}`}>{r.cobros}</b>
      ),
    },
    { nombre: c.devueltos, celda: (r: Resultado) => <b className="cifra">{r.devueltos}</b> },
    {
      nombre: c.reserva,
      celda: (r: Resultado) => (
        <span className={r.reserva === "perdida" ? "text-rojo" : "text-verde"}>
          {c.reservas[r.reserva]}
        </span>
      ),
    },
    {
      nombre: c.aviso,
      celda: (r: Resultado) => (
        <span className={color(r.aviso === "mal")}>{c.avisos[r.aviso]}</span>
      ),
    },
  ];
  return (
    <table className="comparacion">
      <caption>{c.titulo}</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">{c.sin}</th>
          <th scope="col">{c.con}</th>
        </tr>
      </thead>
      <tbody>
        {filas.map(({ nombre, celda }) => (
          <tr key={nombre}>
            <th scope="row">{nombre}</th>
            <td>{celda(lados[0])}</td>
            <td>{celda(lados[1])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
