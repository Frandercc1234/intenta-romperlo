import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sintetizar } from "./sintetizar.ts";

const { todos, deTipo, uno, permisos, despliegue } = sintetizar();
const atributo = (id: string) => ({ "Fn::GetAtt": [id, "Arn"] });

const [tabla] = uno("AWS::DynamoDB::Table");
const [cola] = uno("AWS::SQS::Queue", "Trabajo");
const [proveedor] = uno("AWS::Lambda::Function", "Proveedor");
const [api] = uno("AWS::ApiGatewayV2::Api");

const registros = (funcion: string) => ({
  acciones: ["logs:CreateLogStream", "logs:PutLogEvents"],
  recurso: atributo(uno("AWS::Logs::LogGroup", `${funcion}Registros`)[0]),
});
const leerYEscribir = {
  acciones: ["GetItem", "PutItem", "Query", "UpdateItem"].map((a) => `dynamodb:${a}`),
  recurso: atributo(tabla),
};
const enviar = {
  acciones: ["sqs:GetQueueAttributes", "sqs:GetQueueUrl", "sqs:SendMessage"],
  recurso: atributo(cola),
};

describe("permisos de cada función, y ni uno más", () => {
  it.each([
    ["Proveedor", [leerYEscribir]],
    [
      "Worker",
      [
        leerYEscribir,
        {
          acciones: [
            "ChangeMessageVisibility",
            "DeleteMessage",
            "GetQueueAttributes",
            "GetQueueUrl",
            "ReceiveMessage",
            "SendMessage",
          ].map((a) => `sqs:${a}`),
          recurso: atributo(cola),
        },
        { acciones: ["lambda:InvokeFunction"], recurso: atributo(proveedor) },
      ],
    ],
    ["ApiFuncion", [leerYEscribir, enviar]],
    [
      "Vigilante",
      [
        leerYEscribir,
        {
          acciones: ["dynamodb:Query"],
          recurso: { "Fn::Join": ["", [atributo(tabla), "/index/GSI1"]] },
        },
        enviar,
      ],
    ],
    [
      "Freno",
      [
        {
          acciones: ["apigateway:PATCH"],
          recurso: {
            "Fn::Join": [
              "",
              ["arn:", { Ref: "AWS::Partition" }, ":apigateway:us-east-2::/apis/", { Ref: api }],
            ],
          },
        },
      ],
    ],
  ])("%s", (funcion, esperados) => {
    expect(permisos(funcion)).toEqual([registros(funcion), ...esperados]);
  });

  // El único `*` que queda es el de los flujos dentro del grupo de registros propio, que va
  // incluido en el ARN del grupo y no se puede quitar: el nombre de cada flujo no se sabe antes.
  it("sin comodines en acciones ni recursos, y sin políticas gestionadas", () => {
    for (const [, politica] of deTipo("AWS::IAM::Policy")) {
      for (const { Action, Resource } of politica.Properties.PolicyDocument.Statement) {
        expect(JSON.stringify([Action, Resource])).not.toContain("*");
      }
    }
    for (const [, rol] of deTipo("AWS::IAM::Role")) {
      expect(rol.Properties.ManagedPolicyArns).toBeUndefined();
      expect(rol.Properties.Policies).toBeUndefined();
    }
    expect(Object.values(todos).filter((r) => r.Type === "AWS::IAM::ManagedPolicy")).toEqual([]);
  });

  it("ninguna transacción borra ni usa ConditionCheck", () => {
    const raiz = new URL("../../backend/src/", import.meta.url);
    for (const ruta of readdirSync(raiz, { recursive: true, encoding: "utf8" })) {
      if (!ruta.endsWith(".ts")) continue;
      const codigo = readFileSync(new URL(ruta.replaceAll("\\", "/"), raiz), "utf8");
      expect(codigo).not.toMatch(/\b(Delete|ConditionCheck): \{|DeleteCommand|BatchWriteCommand/);
    }
  });

  it("el backend no usa en la tabla nada que estos permisos no cubran", () => {
    const raiz = new URL("../../backend/src/", import.meta.url);
    const usados = readdirSync(raiz, { recursive: true, encoding: "utf8" })
      .filter((ruta) => ruta.endsWith(".ts"))
      .flatMap((ruta) => {
        const codigo = readFileSync(new URL(ruta.replaceAll("\\", "/"), raiz), "utf8");
        if (!codigo.includes("@aws-sdk/lib-dynamodb")) return [];
        return [...codigo.matchAll(/new (\w+Command)\b/g)].map((m) => m[1]);
      })
      // Los de crear y borrar la tabla son de local y de las pruebas.
      .filter((comando) => !/Table|TimeToLive/.test(comando!));

    expect([...new Set(usados)].sort()).toEqual([
      "GetCommand",
      "PutCommand",
      "QueryCommand",
      "TransactWriteCommand",
      "UpdateCommand",
    ]);
  });
});

describe("rol de GitHub", () => {
  const roles = Object.values(despliegue).filter((r) => r.Type === "AWS::IAM::Role");
  const politicas = Object.values(despliegue).filter((r) => r.Type === "AWS::IAM::Policy");

  it("solo lo asume main de este repo, con el sub exacto y sin comodines", () => {
    const [proveedorOidc] = Object.entries(despliegue).find(
      ([, r]) => r.Type === "AWS::IAM::OIDCProvider",
    )!;

    expect(roles).toHaveLength(1);
    expect(roles[0]!.Properties.AssumeRolePolicyDocument.Statement).toEqual([
      {
        Effect: "Allow",
        Principal: { Federated: { Ref: proveedorOidc } },
        Action: "sts:AssumeRoleWithWebIdentity",
        Condition: {
          StringEquals: {
            "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
            "token.actions.githubusercontent.com:sub":
              "repo:Frandercc1234@117130322/intenta-romperlo@1518814772:ref:refs/heads/main",
          },
        },
      },
    ]);
  });

  it("solo puede asumir los roles cdk-* de esta cuenta", () => {
    expect(roles[0]!.Properties.ManagedPolicyArns).toBeUndefined();
    expect(politicas.flatMap((p) => p.Properties.PolicyDocument.Statement)).toEqual([
      {
        Effect: "Allow",
        Action: "sts:AssumeRole",
        Resource: {
          "Fn::Join": [
            "",
            ["arn:", { Ref: "AWS::Partition" }, ":iam::", { Ref: "AWS::AccountId" }, ":role/cdk-*"],
          ],
        },
      },
    ]);
  });
});
