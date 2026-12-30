import "@fontsource-variable/archivo/standard.css";
import "@fontsource/ibm-plex-mono/400.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { crearApi } from "./api/cliente.ts";
import { App } from "./App.tsx";
import "./estilos.css";

const api = crearApi(import.meta.env.VITE_API_URL ?? "http://localhost:3000");

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
);
