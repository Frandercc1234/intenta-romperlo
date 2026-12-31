import { describe, expect, it } from "vitest";
import { crearApp } from "../lib/crear-app.ts";
import { ENTORNO, propsApp, sintetizar } from "./sintetizar.ts";

const FUNCIONES = ["Proveedor", "Worker", "ApiFuncion", "Vigilante", "Freno"];
const { app, todos, deTipo, uno } = sintetizar();
const atributo = (id: string) => ({ "Fn::GetAtt": [id, "Arn"] });

describe("colas", () => {
  it("una sola cola con consumidor, de a un mensaje y sin maxConcurrency", () => {
    const [, consumo] = uno("AWS::Lambda::EventSourceMapping");
    const [trabajo, cola] = uno("AWS::SQS::Queue", "Trabajo");
    const [worker] = uno("AWS::Lambda::Function", "Worker");

    expect(consumo.Properties).toEqual({
      BatchSize: 1,
      EventSourceArn: atributo(trabajo),
      FunctionName: { Ref: worker },
      FunctionResponseTypes: ["ReportBatchItemFailures"],
    });
    expect(cola.Properties).toMatchObject({ QueueName: "trabajo", VisibilityTimeout: 90 });
  });

  it("tras 5 entregas va a trabajo-dlq, que no tiene consumidor", () => {
    const [muertos, dlq] = uno("AWS::SQS::Queue", "Muertos");
    const [, cola] = uno("AWS::SQS::Queue", "Trabajo");

    expect(dlq.Properties.QueueName).toBe("trabajo-dlq");
    expect(cola.Properties.RedrivePolicy).toEqual({
      deadLetterTargetArn: atributo(muertos),
      maxReceiveCount: 5,
    });
    expect(deTipo("AWS::SQS::Queue")).toHaveLength(2);
  });
});

describe("tabla", () => {
  it("aprovisionada 20/15, GSI1 5/5 y TTL", () => {
    app.hasResourceProperties("AWS::DynamoDB::Table", {
      TableName: "intenta-romperlo",
      ProvisionedThroughput: { ReadCapacityUnits: 15, WriteCapacityUnits: 20 },
      TimeToLiveSpecification: { AttributeName: "expira", Enabled: true },
      GlobalSecondaryIndexes: [
        {
          IndexName: "GSI1",
          Projection: { ProjectionType: "KEYS_ONLY" },
          ProvisionedThroughput: { ReadCapacityUnits: 5, WriteCapacityUnits: 5 },
        },
      ],
    });
    expect(uno("AWS::DynamoDB::Table")[1].Properties.BillingMode).toBeUndefined();
  });

  it("sin autoescalado", () => {
    const tipos = Object.values(todos).map((r) => r.Type);

    expect(tipos.filter((t) => t.startsWith("AWS::ApplicationAutoScaling"))).toEqual([]);
  });
});

describe("funciones", () => {
  it("son cinco, en Node 24, y ninguna de relleno puesta por CDK", () => {
    expect(deTipo("AWS::Lambda::Function")).toHaveLength(FUNCIONES.length);
    for (const nombre of FUNCIONES) {
      expect(uno("AWS::Lambda::Function", nombre)[1].Properties.Runtime).toBe("nodejs24.x");
    }
  });

  it.each(FUNCIONES)("%s guarda sus registros 14 días", (nombre) => {
    const [, funcion] = uno("AWS::Lambda::Function", nombre);
    const [grupo, registros] = uno("AWS::Logs::LogGroup", `${nombre}Registros`);

    expect(funcion.Properties.LoggingConfig.LogGroup).toEqual({ Ref: grupo });
    expect(registros.Properties.RetentionInDays).toBe(14);
  });

  it.each([
    ["Proveedor", 10, ["TABLA"]],
    ["Worker", 15, ["COLA_URL", "PROVEEDOR_ARN", "TABLA"]],
    ["ApiFuncion", 10, ["COLA_URL", "TABLA"]],
    ["Vigilante", 120, ["COLA_URL", "TABLA"]],
    ["Freno", 30, ["API_ID", "TABLA"]],
  ])("%s: %i s y sus variables", (nombre, segundos, variables) => {
    const [, { Properties }] = uno("AWS::Lambda::Function", nombre);

    expect(Properties.Timeout).toBe(segundos);
    expect(Object.keys(Properties.Environment.Variables).sort()).toEqual(variables);
  });

  it("el proveedor y el worker tienen 512 MB", () => {
    for (const nombre of ["Proveedor", "Worker"]) {
      expect(uno("AWS::Lambda::Function", nombre)[1].Properties.MemorySize).toBe(512);
    }
  });

  it("solo el worker puede reenviarse mensajes en bucle", () => {
    const conBucle = deTipo("AWS::Lambda::Function").filter(
      ([, r]) => r.Properties.RecursiveLoop !== undefined,
    );

    expect(conBucle).toEqual([uno("AWS::Lambda::Function", "Worker")]);
    expect(conBucle[0]![1].Properties.RecursiveLoop).toBe("Allow");
  });

  it("el vigilante corre cada hora y no se reintenta", () => {
    const [vigilante] = uno("AWS::Lambda::Function", "Vigilante");

    app.hasResourceProperties("AWS::Lambda::EventInvokeConfig", {
      FunctionName: { Ref: vigilante },
      MaximumRetryAttempts: 0,
    });
    app.hasResourceProperties("AWS::Events::Rule", {
      ScheduleExpression: "rate(1 hour)",
      Targets: [{ Arn: atributo(vigilante) }],
    });
  });
});

describe("API", () => {
  it("20 por segundo y ráfaga de 100, en el stage $default", () => {
    app.resourceCountIs("AWS::ApiGatewayV2::Stage", 1);
    app.hasResourceProperties("AWS::ApiGatewayV2::Stage", {
      StageName: "$default",
      AutoDeploy: true,
      DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 100 },
    });
  });

  it("CORS solo para la web y localhost, sin comodines", () => {
    const [, api] = uno("AWS::ApiGatewayV2::Api");

    expect(api.Properties.CorsConfiguration).toEqual({
      AllowOrigins: [ENTORNO.WEB_ORIGIN, "http://localhost:5173"],
      AllowMethods: ["GET", "POST", "OPTIONS"],
      AllowHeaders: ["content-type", "idempotency-key"],
    });
    // Si la propiedad estuviera, un despliegue podría quitar el freno sin que nadie lo pida.
    expect(api.Properties.DisableExecuteApiEndpoint).toBeUndefined();
  });

  it("antes de tener la web, localhost no se repite", () => {
    const local = sintetizar({ ...ENTORNO, WEB_ORIGIN: "http://localhost:5173" });
    const [, api] = local.uno("AWS::ApiGatewayV2::Api");

    expect(api.Properties.CorsConfiguration.AllowOrigins).toEqual(["http://localhost:5173"]);
  });
});

describe("gasto y alarmas", () => {
  const [temaFreno] = uno("AWS::SNS::Topic", "TemaFreno");
  const [temaAlertas] = uno("AWS::SNS::Topic", "TemaAlertas");

  it("3 USD sin créditos: correo al 50 %, y freno con correo al 100, 200 y 300 %", () => {
    const [, { Properties, DependsOn }] = uno("AWS::Budgets::Budget");
    const avisos = Properties.NotificationsWithSubscribers.map(
      (n: { Notification: Record<string, unknown>; Subscribers: unknown[] }) => [
        n.Notification.NotificationType,
        n.Notification.ComparisonOperator,
        n.Notification.Threshold,
        n.Notification.ThresholdType,
        n.Subscribers,
      ],
    );
    const correo = [{ SubscriptionType: "EMAIL", Address: ENTORNO.CORREO_ALERTAS }];
    const freno = [{ SubscriptionType: "SNS", Address: { Ref: temaFreno } }, ...correo];

    expect(Properties.Budget).toEqual({
      BudgetType: "COST",
      TimeUnit: "MONTHLY",
      BudgetLimit: { Amount: 3, Unit: "USD" },
      CostTypes: { IncludeCredit: false },
    });
    expect(avisos).toEqual([
      ["ACTUAL", "GREATER_THAN", 50, "PERCENTAGE", correo],
      ["ACTUAL", "GREATER_THAN", 100, "PERCENTAGE", freno],
      ["ACTUAL", "GREATER_THAN", 200, "PERCENTAGE", freno],
      ["ACTUAL", "GREATER_THAN", 300, "PERCENTAGE", freno],
    ]);
    // El permiso para publicar tiene que existir antes que el presupuesto.
    expect(DependsOn).toContain(uno("AWS::SNS::TopicPolicy")[0]);
  });

  it("budgets.amazonaws.com puede publicar en el tema del freno, solo desde esta cuenta", () => {
    const [, politica] = uno("AWS::SNS::TopicPolicy");

    expect(politica.Properties.Topics).toEqual([{ Ref: temaFreno }]);
    expect(politica.Properties.PolicyDocument.Statement).toEqual([
      {
        Effect: "Allow",
        Sid: "0",
        Principal: { Service: "budgets.amazonaws.com" },
        Action: "sns:Publish",
        Resource: { Ref: temaFreno },
        Condition: {
          StringEquals: { "aws:SourceAccount": { Ref: "AWS::AccountId" } },
          ArnLike: {
            "aws:SourceArn": {
              "Fn::Join": [
                "",
                ["arn:", { Ref: "AWS::Partition" }, ":budgets::", { Ref: "AWS::AccountId" }, ":*"],
              ],
            },
          },
        },
      },
    ]);
  });

  it("al tema del freno solo está suscrito el freno", () => {
    const [freno] = uno("AWS::Lambda::Function", "Freno");
    const suscritos = deTipo("AWS::SNS::Subscription")
      .filter(([, r]) => r.Properties.TopicArn.Ref === temaFreno)
      .map(([, r]) => [r.Properties.Protocol, r.Properties.Endpoint]);

    expect(suscritos).toEqual([["lambda", atributo(freno)]]);
  });

  it("las alarmas van a correo, nunca al tema que apaga la API", () => {
    app.hasResourceProperties("AWS::SNS::Subscription", {
      Protocol: "email",
      TopicArn: { Ref: temaAlertas },
    });
    for (const [, alarma] of deTipo("AWS::CloudWatch::Alarm")) {
      expect(alarma.Properties.AlarmActions).toEqual([{ Ref: temaAlertas }]);
    }
  });

  it("avisa si el freno falla", () => {
    const [freno] = uno("AWS::Lambda::Function", "Freno");

    app.hasResourceProperties("AWS::CloudWatch::Alarm", {
      MetricName: "Errors",
      Namespace: "AWS/Lambda",
      Dimensions: [{ Name: "FunctionName", Value: { Ref: freno } }],
      Statistic: "Sum",
      Period: 300,
      EvaluationPeriods: 1,
      ComparisonOperator: "GreaterThanThreshold",
      Threshold: 0,
      AlarmActions: [{ Ref: temaAlertas }],
    });
  });

  it("avisa si trabajo-dlq tiene mensajes", () => {
    const [muertos] = uno("AWS::SQS::Queue", "Muertos");

    app.hasResourceProperties("AWS::CloudWatch::Alarm", {
      MetricName: "ApproximateNumberOfMessagesVisible",
      Dimensions: [{ Name: "QueueName", Value: { "Fn::GetAtt": [muertos, "QueueName"] } }],
      Statistic: "Maximum",
      ComparisonOperator: "GreaterThanThreshold",
      Threshold: 0,
    });
  });

  it("avisa si el worker pasa de 20,000 invocaciones en 24 horas", () => {
    const [worker] = uno("AWS::Lambda::Function", "Worker");

    app.hasResourceProperties("AWS::CloudWatch::Alarm", {
      MetricName: "Invocations",
      Namespace: "AWS/Lambda",
      Dimensions: [{ Name: "FunctionName", Value: { Ref: worker } }],
      Statistic: "Sum",
      Period: 86400,
      EvaluationPeriods: 1,
      ComparisonOperator: "GreaterThanThreshold",
      Threshold: 20000,
    });
  });
});

it("el correo no aparece en ningún id de recurso, tampoco sin puntuación", () => {
  const plano = ENTORNO.CORREO_ALERTAS.replace(/[^a-z0-9]/gi, "").toLowerCase();

  for (const id of Object.keys(todos)) expect(id.toLowerCase()).not.toContain(plano);
});

it("los dos stacks están protegidos contra borrado, y los datos se van con el stack", () => {
  const { principal, despliegue } = crearApp(ENTORNO, propsApp());

  expect([principal.terminationProtection, despliegue.terminationProtection]).toEqual([true, true]);
  for (const tipo of ["AWS::DynamoDB::Table", "AWS::Logs::LogGroup"]) {
    for (const [, r] of deTipo(tipo)) expect(r.DeletionPolicy).toBe("Delete");
  }
});

it("la plantilla no lleva ningún número de cuenta", () => {
  expect(JSON.stringify(todos)).not.toMatch(/\b\d{12}\b/);
});
