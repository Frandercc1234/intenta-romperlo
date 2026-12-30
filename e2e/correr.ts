/** Levanta DynamoDB Local, corre Playwright y deja Docker como estaba. */
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const aqui = fileURLToPath(new URL(".", import.meta.url));
const compose = (...args: string[]) =>
  execFileSync("docker", ["compose", ...args], { cwd: aqui, encoding: "utf8" });

const yaEstaba = compose("ps", "--status", "running", "-q", "dynamodb").trim() !== "";
// Con Ctrl+C se cierra Playwright, pero esto sigue hasta apagar lo que encendió.
process.on("SIGINT", () => {});
let estado: number;
try {
  compose("up", "-d", "--wait");
  const playwright = fileURLToPath(import.meta.resolve("@playwright/test/cli"));
  const argumentos = [playwright, "test", ...process.argv.slice(2)];
  estado = spawnSync(process.execPath, argumentos, { cwd: aqui, stdio: "inherit" }).status ?? 1;
} finally {
  if (!yaEstaba) compose("stop");
}
process.exit(estado);
