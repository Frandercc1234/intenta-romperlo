import { App, type AppProps } from "aws-cdk-lib";
import { leerConfiguracion } from "./configuracion.ts";
import { StackApp } from "./stack-app.ts";
import { StackDespliegue } from "./stack-despliegue.ts";

export function crearApp(entorno: NodeJS.ProcessEnv, props?: AppProps) {
  const config = leerConfiguracion(entorno);
  const app = new App(props);
  // Sin `account`: el número de cuenta no se escribe en ningún lado y synth no pide credenciales.
  const comun = { env: { region: "us-east-2" }, terminationProtection: true };
  return {
    app,
    principal: new StackApp(app, "IntentaRomperlo", config, comun),
    despliegue: new StackDespliegue(app, "IntentaRomperloDespliegue", comun),
  };
}
