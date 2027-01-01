import type {
  Cobro,
  CodigoError,
  Evento,
  Reporte,
  Reserva,
  Sabotaje,
} from "@intenta-romperlo/compartido";

export interface Sesion {
  sesionId: string;
  cuposDisponibles: number;
}

export interface Pedido {
  sesionId: string;
  sabotajes: Sabotaje[];
  defensas: boolean;
  prueba: boolean;
}

export interface Vista {
  reserva: Reserva;
  eventos: Evento[];
  cobros: Cobro[];
  reporte: Reporte | null;
}

export interface Contador {
  reservas: number;
  ataques: number;
  cobrosDobles: number;
  reservasPerdidas: number;
}

export interface Api {
  crearSesion(): Promise<Sesion>;
  leerSesion(sesionId: string): Promise<Sesion>;
  reservar(clave: string, pedido: Pedido): Promise<{ reservaId: string }>;
  verReserva(reservaId: string): Promise<Vista>;
  encenderAvisos(reservaId: string): Promise<void>;
  contador(): Promise<Contador>;
  /** `true` si el servidor contesta algo, aunque el navegador no deje leerlo. */
  alcanzable(): Promise<boolean>;
}

/** `estado` falta si la petición no tuvo respuesta; `codigo`, si la respuesta no lo trae. */
export class ErrorApi extends Error {
  readonly estado: number | undefined;
  readonly codigo: CodigoError | undefined;
  /** La petición se cortó por plazo: es lentitud, no un rechazo. */
  readonly agotada: boolean;

  constructor(estado?: number, codigo?: CodigoError, agotada = false) {
    super(codigo ?? String(estado ?? "sin respuesta"));
    this.estado = estado;
    this.codigo = codigo;
    this.agotada = agotada;
  }
}

/** Una petición colgada no puede detener la consulta. */
const PLAZO_MS = 10_000;

export function crearApi(base: string, pedir: typeof fetch = fetch): Api {
  async function llamar<T>(metodo: "GET" | "POST", ruta: string, extra: RequestInit = {}) {
    let respuesta: Response;
    try {
      respuesta = await pedir(base + ruta, {
        method: metodo,
        signal: AbortSignal.timeout(PLAZO_MS),
        ...extra,
      });
    } catch (error) {
      const agotada = error instanceof Error && error.name === "TimeoutError";
      throw new ErrorApi(undefined, undefined, agotada);
    }
    // API Gateway puede responder con un cuerpo que no es el de la API.
    const cuerpo = await respuesta.json().catch(() => undefined);
    if (!respuesta.ok) throw new ErrorApi(respuesta.status, cuerpo?.error?.codigo);
    if (cuerpo === undefined) throw new ErrorApi(respuesta.status);
    return cuerpo as T;
  }

  return {
    crearSesion: () => llamar("POST", "/sesiones"),
    leerSesion: (sesionId) => llamar("GET", `/sesiones/${sesionId}`),
    reservar: (clave, pedido) =>
      llamar("POST", "/reservas", {
        headers: { "content-type": "application/json", "idempotency-key": clave },
        body: JSON.stringify(pedido),
      }),
    verReserva: (reservaId) => llamar("GET", `/reservas/${reservaId}`),
    encenderAvisos: async (reservaId) => {
      await llamar("POST", `/reservas/${reservaId}/avisos/encender`);
    },
    contador: () => llamar("GET", "/contador"),
    alcanzable: () =>
      pedir(base + "/contador", {
        mode: "no-cors",
        cache: "no-store",
        signal: AbortSignal.timeout(PLAZO_MS),
      }).then(
        () => true,
        () => false,
      ),
  };
}
