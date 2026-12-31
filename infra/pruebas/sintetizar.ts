import { readFileSync } from "node:fs";
import type { AppProps } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { crearApp } from "../lib/crear-app.ts";

/** Valores de ejemplo: ni el correo ni la cuenta reales aparecen en las pruebas. */
export const ENTORNO = {
  CORREO_ALERTAS: "alertas@example.com",
  WEB_ORIGIN: "https://demo.example.com",
};

const { context } = JSON.parse(readFileSync(new URL("../cdk.json", import.meta.url), "utf8")) as {
  context: Record<string, unknown>;
};

/** Las mismas marcas de `cdk.json` que usa `synth`; sin empaquetar, salvo que se pida. */
export const propsApp = (extra: AppProps = {}): AppProps => ({
  ...extra,
  context: { ...context, "aws:cdk:bundling-stacks": [], ...extra.context },
});

export interface Recurso {
  Type: string;
  Properties: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  DependsOn?: string[];
  DeletionPolicy?: string;
}

export function sintetizar(entorno: NodeJS.ProcessEnv = ENTORNO) {
  const { principal, despliegue } = crearApp(entorno, propsApp());
  const app = Template.fromStack(principal);
  const entrada = Template.fromStack(despliegue);

  const recursos = (plantilla: Template) => plantilla.toJSON().Resources as Record<string, Recurso>;
  const todos = recursos(app);
  const deTipo = (tipo: string) => Object.entries(todos).filter(([, r]) => r.Type === tipo);

  /** El único recurso de ese tipo cuyo id lógico empieza así. */
  function uno(tipo: string, prefijo = ""): [string, Recurso] {
    const hallados = deTipo(tipo).filter(([id]) => id.startsWith(prefijo));
    if (hallados.length !== 1) {
      throw new Error(`Se esperaba un ${tipo} «${prefijo}» y hay ${hallados.length}`);
    }
    return hallados[0]!;
  }

  /** Las declaraciones de permisos del rol de una función. */
  function permisos(funcion: string) {
    const [rol] = uno("AWS::IAM::Role", `${funcion}Rol`);
    return deTipo("AWS::IAM::Policy")
      .filter(([, r]) => r.Properties.Roles.some((x: { Ref: string }) => x.Ref === rol))
      .flatMap(([, r]) => r.Properties.PolicyDocument.Statement)
      .map((s) => {
        if (s.Effect !== "Allow" || s.Condition) throw new Error(`Permiso raro en ${funcion}`);
        return { acciones: [s.Action].flat() as string[], recurso: s.Resource as unknown };
      });
  }

  return { app, entrada, todos, deTipo, uno, permisos, despliegue: recursos(entrada) };
}
