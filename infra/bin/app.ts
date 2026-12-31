import { crearApp } from "../lib/crear-app.ts";

try {
  crearApp(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
