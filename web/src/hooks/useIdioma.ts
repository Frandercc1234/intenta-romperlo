import { useEffect, useState } from "react";
import { elegirIdioma, type Idioma } from "../logica/idioma.ts";
import { en } from "../textos/en.ts";
import { es } from "../textos/es.ts";

const TEXTOS = { es, en };
const CLAVE = "idioma";

function guardado() {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

export function useIdioma() {
  const [idioma, setIdioma] = useState(() =>
    elegirIdioma(new URLSearchParams(location.search).get("lang"), guardado()),
  );
  const t = TEXTOS[idioma];

  useEffect(() => {
    document.documentElement.lang = idioma;
    document.title = t.titulo;
  }, [idioma, t]);

  function cambiar(nuevo: Idioma) {
    setIdioma(nuevo);
    const url = new URL(location.href);
    url.searchParams.set("lang", nuevo);
    history.replaceState(null, "", url);
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin almacenamiento, el idioma queda solo en la URL.
    }
  }

  return { idioma, t, cambiar };
}
