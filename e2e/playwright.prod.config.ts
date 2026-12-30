import { defineConfig } from "@playwright/test";
import { proyectos } from "./playwright.config.ts";

const url = process.env.E2E_URL;
if (!url) throw new Error("Falta la variable E2E_URL con la dirección de la web");

// Contra una web ya publicada: solo los flujos básicos, y no levanta nada.
export default defineConfig({
  testDir: "./pruebas",
  testMatch: "basicos.spec.ts",
  workers: 2,
  retries: 0,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: proyectos,
});
