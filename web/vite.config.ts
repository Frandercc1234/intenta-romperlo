import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { precargarFuente } from "./precargar-fuente.ts";

export default defineConfig({
  plugins: [react(), tailwindcss(), precargarFuente()],
  // El CORS local solo autoriza el puerto 5173: si está ocupado, mejor fallar que cambiar.
  server: { port: 5173, strictPort: true },
});
