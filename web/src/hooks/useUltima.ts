import { useState } from "react";

/** El último valor que no fue `undefined`. */
export function useUltima<T>(valor: T | undefined) {
  const [ultima, setUltima] = useState(valor);
  if (valor !== undefined && valor !== ultima) setUltima(valor);
  return ultima;
}
