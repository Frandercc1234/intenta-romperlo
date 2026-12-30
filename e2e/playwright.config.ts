import { defineConfig, devices } from "@playwright/test";

// Una tabla por corrida: así nunca se llega al tope de 500 reservas del día.
const TABLA = `e2e-${Date.now()}`;
const WEB = "http://localhost:5173";
const API = "http://localhost:3000";

export const proyectos = [
  { name: "escritorio", use: devices["Desktop Chrome"] },
  { name: "movil", use: devices["Pixel 7"] },
];

export default defineConfig({
  testDir: "./pruebas",
  fullyParallel: true,
  workers: 2,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: { baseURL: WEB, trace: "retain-on-failure" },
  projects: proyectos,
  // DynamoDB Local lo levanta y lo apaga correr.ts.
  webServer: [
    {
      command: "node ../backend/src/local/dev-api.ts",
      url: `${API}/contador`,
      env: { TABLA, WEB_ORIGIN: WEB },
      reuseExistingServer: false,
      stdout: "ignore",
    },
    {
      command: "npx vite build && npx vite preview --port 5173 --strictPort",
      cwd: "../web",
      url: WEB,
      // Incluye el build: en una máquina lenta el plazo de un minuto no alcanza.
      timeout: 120_000,
      env: { VITE_API_URL: API },
      reuseExistingServer: false,
      stdout: "ignore",
    },
  ],
});
