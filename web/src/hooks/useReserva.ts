import type { Sabotaje } from "@intenta-romperlo/compartido";
import { useRef, useState } from "react";
import { ErrorApi, type Api, type Pedido, type Vista } from "../api/cliente.ts";
import { apagada, sinRespuesta } from "../logica/apagada.ts";
import { resultadoDe, type Resultados } from "../logica/comparacion.ts";
import { esperar } from "../logica/esperar.ts";
import { enviarReserva, terminada } from "../logica/reservas.ts";
import { useConsulta } from "./useConsulta.ts";

export interface Opciones {
  api: Api;
  sesionId: string | null;
  renovarSesion: () => Promise<string>;
  prueba: boolean;
}

type Fase = "libre" | "enviando" | "siguiendo" | "terminada";
type Problema = null | "red" | "limite" | "lento" | "pausa" | "pausada";

interface Estado {
  fase: Fase;
  problema: Problema;
  reservaId: string | null;
  vista: Vista | null;
  avisoFallo: boolean;
  encendiendo: boolean;
}

const VACIO: Estado = {
  fase: "libre",
  problema: null,
  reservaId: null,
  vista: null,
  avisoFallo: false,
  encendiendo: false,
};

function problemaDe(error: unknown): Problema {
  const codigo = error instanceof ErrorApi ? error.codigo : undefined;
  if (codigo === "LIMITE_SESION") return "limite";
  return codigo === "LIMITE_DIARIO" ? "pausa" : "red";
}

/** La reserva en curso: mandarla, seguirla, encender sus avisos y guardar cómo terminó. */
export function useReserva({ api, sesionId, renovarSesion, prueba }: Opciones) {
  const [estado, setEstado] = useState(VACIO);
  const [resultados, setResultados] = useState<Resultados>({});
  const cambiar = (cambios: Partial<Estado>) => setEstado((e) => ({ ...e, ...cambios }));
  /** El último intento: reintentar lo repite con la misma clave. */
  const intento = useRef<{ clave: string; pedido: Pedido } | null>(null);
  /** Sube con cada envío y al limpiar: una respuesta vieja se ignora. */
  const turno = useRef(0);
  const enviando = useRef(false);

  /** `true` solo si no hubo respuesta y es porque la API está apagada. */
  async function seApago(error: unknown) {
    const actual = intento.current?.pedido.sesionId;
    return !!actual && sinRespuesta(error) && (await apagada(api, actual, esperar));
  }

  async function enviar() {
    const actual = intento.current;
    if (!actual || enviando.current) return;
    enviando.current = true;
    const mio = ++turno.current;
    setEstado({ ...VACIO, fase: "enviando" });
    const mandar = () => enviarReserva(api, actual.clave, actual.pedido);
    try {
      const reservaId = await mandar().catch(async (error: unknown) => {
        if (!(error instanceof ErrorApi && error.codigo === "SESION_NO_EXISTE")) throw error;
        actual.pedido = { ...actual.pedido, sesionId: await renovarSesion() };
        return mandar();
      });
      if (mio === turno.current) cambiar({ fase: "siguiendo", reservaId });
    } catch (error) {
      const problema = (await seApago(error)) ? "pausa" : problemaDe(error);
      if (mio === turno.current) cambiar({ fase: "libre", problema });
    } finally {
      if (mio === turno.current) enviando.current = false;
    }
  }

  function reservar(sabotajes: Sabotaje[], defensas: boolean) {
    if (!sesionId || enviando.current) return;
    const pedido = { sesionId, sabotajes, defensas, prueba };
    intento.current = { clave: crypto.randomUUID(), pedido };
    void enviar();
  }

  const detenida = estado.problema === "lento" || estado.problema === "pausada";
  const siguiendo = estado.fase === "siguiendo" && !detenida;
  useConsulta({
    api,
    reservaId: siguiendo ? estado.reservaId : null,
    alRecibir: (vista) => {
      const fin = terminada(vista);
      cambiar({ vista, encendiendo: false, ...(fin && { fase: "terminada" as const }) });
      if (!vista.reporte) return;
      const lado = vista.reserva.defensas ? "con" : "sin";
      setResultados((r) => ({ ...r, [lado]: resultadoDe(vista) }));
    },
    alTardar: () => cambiar({ problema: "lento", encendiendo: false }),
    alFallar: seApago,
    alPausar: () => cambiar({ problema: "pausada", encendiendo: false }),
  });

  async function encenderAvisos() {
    const { reservaId, encendiendo } = estado;
    if (!reservaId || encendiendo) return;
    const mio = turno.current;
    cambiar({ encendiendo: true, avisoFallo: false });
    try {
      // 409: otro ya los encendió; se consulta igual.
      await api.encenderAvisos(reservaId).catch((error: unknown) => {
        if (!(error instanceof ErrorApi && error.codigo === "AVISO_NO_PENDIENTE")) throw error;
      });
      if (mio === turno.current) cambiar({ fase: "siguiendo", problema: null });
    } catch (error) {
      const pausada = await seApago(error);
      if (mio !== turno.current) return;
      // En pausa se vuelve a «siguiendo», para que «Volver a consultar» consulte de verdad.
      cambiar(
        pausada
          ? { encendiendo: false, problema: "pausada", fase: "siguiendo" }
          : { encendiendo: false, avisoFallo: true, problema: null },
      );
    }
  }

  const ocupado = estado.fase === "enviando" || (siguiendo && !estado.vista?.reporte);

  return {
    ...estado,
    ocupado,
    resultados,
    reservar,
    /** El mismo ataque, con o sin defensas. */
    repetir: (defensas: boolean) => {
      if (intento.current) reservar(intento.current.pedido.sabotajes, defensas);
    },
    /** Devuelve lo que se vuelve a mandar, para que el panel lo muestre. */
    reintentar: () => {
      void enviar();
      return intento.current?.pedido;
    },
    encenderAvisos: () => void encenderAvisos(),
    seguirConsultando: () => cambiar({ problema: null }),
    limpiar: () => {
      turno.current++;
      enviando.current = false;
      intento.current = null;
      setEstado(VACIO);
    },
  };
}
