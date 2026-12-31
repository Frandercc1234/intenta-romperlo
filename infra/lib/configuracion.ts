export interface Configuracion {
  correoAlertas: string;
  origenWeb: string;
}

export const ORIGEN_LOCAL = "http://localhost:5173";

/** Lo que CDK necesita del entorno. Falla antes de sintetizar, con un mensaje claro. */
export function leerConfiguracion(entorno: NodeJS.ProcessEnv): Configuracion {
  const { CORREO_ALERTAS: correoAlertas, WEB_ORIGIN: origenWeb } = entorno;

  if (!correoAlertas) {
    throw new Error("Falta CORREO_ALERTAS: el correo que recibe las alertas de gasto y errores.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoAlertas)) {
    // Sin repetir el valor: este mensaje puede acabar en un registro público.
    throw new Error("CORREO_ALERTAS no parece un correo.");
  }
  if (!origenWeb) {
    throw new Error(`Falta WEB_ORIGIN: la URL de la web. Antes de tenerla, ${ORIGEN_LOCAL}`);
  }
  if (!esOrigen(origenWeb)) {
    throw new Error(
      `WEB_ORIGIN debe ser un origen exacto como https://ejemplo.com o ${ORIGEN_LOCAL}: ` +
        "sin ruta, sin / al final y sin comodines.",
    );
  }
  return { correoAlertas, origenWeb };
}

function esOrigen(texto: string): boolean {
  if (texto === ORIGEN_LOCAL) return true;
  if (texto.includes("*") || !URL.canParse(texto)) return false;
  const url = new URL(texto);
  return url.protocol === "https:" && url.origin === texto;
}
