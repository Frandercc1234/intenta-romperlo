const REPO = "https://github.com/Frandercc1234/intenta-romperlo/blob/main/";

/** El código y la prueba de cada defensa, en el orden de `como.defensas`. */
export const CODIGO_DEFENSAS = [
  ["backend/src/proveedor/proveedor.ts", "backend/pruebas/integracion/proveedor.test.ts"],
  ["backend/src/worker/compensar.ts", "backend/pruebas/integracion/worker.test.ts"],
  ["backend/src/vigilante/rescatar.ts", "backend/pruebas/integracion/simulacion.test.ts"],
].map(([codigo, prueba]) => ({ codigo: REPO + codigo, prueba: REPO + prueba }));
