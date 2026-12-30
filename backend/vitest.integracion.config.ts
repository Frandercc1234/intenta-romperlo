import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["pruebas/integracion/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
