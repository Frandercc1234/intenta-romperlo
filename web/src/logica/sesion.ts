import { ErrorApi, type Api, type Sesion } from "../api/cliente.ts";

export type Almacen = Pick<Storage, "getItem" | "setItem">;

const CLAVE = "sesionId";
const INTENTOS = 3;

/** El navegador puede negar el almacenamiento: entonces cada carga usa una sesión nueva. */
function probar<T>(hacer: () => T): T | null {
  try {
    return hacer();
  } catch {
    return null;
  }
}

export async function sesionNueva(api: Api, almacen: () => Almacen): Promise<Sesion> {
  const nueva = await api.crearSesion();
  probar(() => almacen().setItem(CLAVE, nueva.sesionId));
  return nueva;
}

async function guardadaOnueva(api: Api, almacen: () => Almacen): Promise<Sesion> {
  const guardada = probar(() => almacen().getItem(CLAVE));
  if (guardada) {
    try {
      const { sesionId, cuposDisponibles } = await api.leerSesion(guardada);
      return { sesionId, cuposDisponibles };
    } catch (error) {
      if (!(error instanceof ErrorApi && error.estado === 404)) throw error;
    }
  }
  return sesionNueva(api, almacen);
}

/** `null` si la API está apagada: tres fallos seguidos. */
export async function abrirSesion(
  api: Api,
  almacen: () => Almacen,
  esperar: (ms: number) => Promise<void>,
): Promise<Sesion | null> {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      return await guardadaOnueva(api, almacen);
    } catch {
      if (intento < INTENTOS) await esperar(2000);
    }
  }
  return null;
}
