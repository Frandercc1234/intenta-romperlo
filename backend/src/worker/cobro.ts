import type { MensajeCola, Reserva } from "@intenta-romperlo/compartido";
import { guardarEvento, itemEvento } from "../datos/eventos.ts";
import { escribirSi } from "../datos/transaccion.ts";
import { cambioReserva } from "../datos/transiciones.ts";
import { TiempoAgotado } from "../puertos/proveedor-pagos.ts";
import { abandonar } from "./abandonar.ts";
import { compensar } from "./compensar.ts";
import type { Contexto } from "./contexto.ts";
import { enviar } from "./envios.ts";
import { insistir } from "./insistir.ts";
import { politicaDe } from "./politica.ts";

const MAX_INTENTOS = 3;

export async function cobrar(contexto: Contexto, reserva: Reserva, mensaje: MensajeCola) {
  const { datos, proveedor, ahora } = contexto;
  const { reservaId, monto, sabotajes } = reserva;
  const { intento } = mensaje;
  const politica = politicaDe(reserva);

  let respuesta;
  try {
    const clave = politica.claveDeCobro(reservaId);
    respuesta = await proveedor.cobrar(clave, monto, sabotajes.includes("COBRO_CAE"));
  } catch (error) {
    if (!(error instanceof TiempoAgotado)) throw error;
    const evento = guardarEvento(
      datos,
      reservaId,
      "COBRO_SIN_RESPUESTA",
      "cobro",
      ahora(),
      0,
      intento,
    );
    // Sin defensas, fallar aquí repetiría el mensaje y el cobro. El evento solo se muestra.
    await evento.catch((fallo: unknown) => {
      if (!politica.cobraCadaMensaje) throw fallo;
    });
    // Espera 2 s y 4 s antes del segundo y tercer intento.
    if (intento < MAX_INTENTOS) {
      return enviar(contexto, reservaId, "cobro", intento + 1, intento * 2);
    }
    return politica.sinRespuesta === "compensar"
      ? compensar(contexto, reserva, mensaje)
      : abandonar(contexto, reserva);
  }

  // Anulado o reembolsado: otro mensaje está compensando.
  if (respuesta.estado !== "CAPTURADO") return;

  const marcar = () =>
    escribirSi(datos, [
      cambioReserva(datos.tabla, reservaId, {
        si: { estado: "EN_PROCESO", "pasos.cobro.estado": "PENDIENTE" },
        poner: { "pasos.cobro.estado": "HECHO" },
      }),
      {
        Put: {
          TableName: datos.tabla,
          Item: itemEvento(reservaId, "COBRO_HECHO", "cobro", ahora()),
        },
      },
    ]);
  // Sin defensas se sigue con guia aunque no se haya podido anotar.
  const anotado = await (politica.cobraCadaMensaje ? insistir(marcar) : marcar());
  if (respuesta.repetido) {
    await guardarEvento(datos, reservaId, "COBRO_REPETIDO_EVITADO", "cobro", ahora());
  }
  if (!anotado && !politica.cobraCadaMensaje) return "releer";
  await enviar(contexto, reservaId, "guia");
}
