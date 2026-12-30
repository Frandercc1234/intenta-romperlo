import { useSyncExternalStore } from "react";

function suscribir(avisar: () => void) {
  document.addEventListener("visibilitychange", avisar);
  return () => document.removeEventListener("visibilitychange", avisar);
}

export const useVisible = () => useSyncExternalStore(suscribir, () => !document.hidden);
