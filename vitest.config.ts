import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["*/src/**/*.test.ts", "*/pruebas/**/*.test.ts"],
    // Las de integración necesitan Docker y se corren con test:integracion.
    exclude: ["**/node_modules/**", "**/integracion/**"],
  },
});
