import { Aws, Duration } from "aws-cdk-lib";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import {
  ComparisonOperator,
  Stats,
  TreatMissingData,
  type Metric,
} from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { PolicyStatement, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import { Subscription, SubscriptionProtocol, Topic } from "aws-cdk-lib/aws-sns";
import { LambdaSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import type { IQueue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

export const INVOCACIONES_MAXIMAS_DIA = 20_000;

/** El presupuesto de 3 USD: correo al 50 %, y freno con correo al 100, 200 y 300 %. */
export function crearPresupuesto(ambito: Construct, correo: string, freno: IFunction): void {
  const tema = new Topic(ambito, "TemaFreno");
  tema.addSubscription(new LambdaSubscription(freno));
  tema.addToResourcePolicy(
    new PolicyStatement({
      principals: [new ServicePrincipal("budgets.amazonaws.com")],
      actions: ["sns:Publish"],
      resources: [tema.topicArn],
      conditions: {
        StringEquals: { "aws:SourceAccount": Aws.ACCOUNT_ID },
        ArnLike: { "aws:SourceArn": `arn:${Aws.PARTITION}:budgets::${Aws.ACCOUNT_ID}:*` },
      },
    }),
  );

  const porCorreo = { subscriptionType: "EMAIL", address: correo };
  const alFreno = { subscriptionType: "SNS", address: tema.topicArn };
  const alPasar = (threshold: number, subscribers: (typeof porCorreo)[]) => ({
    notification: {
      notificationType: "ACTUAL",
      comparisonOperator: "GREATER_THAN",
      threshold,
      thresholdType: "PERCENTAGE",
    },
    subscribers,
  });
  const presupuesto = new CfnBudget(ambito, "Presupuesto", {
    budget: {
      budgetType: "COST",
      timeUnit: "MONTHLY",
      budgetLimit: { amount: 3, unit: "USD" },
      // Con créditos, el gasto se vería en cero mientras queden.
      costTypes: { includeCredit: false },
    },
    notificationsWithSubscribers: [
      alPasar(50, [porCorreo]),
      ...[100, 200, 300].map((porciento) => alPasar(porciento, [alFreno, porCorreo])),
    ],
  });
  // AWS comprueba al crear el presupuesto que puede publicar en el tema.
  presupuesto.node.addDependency(tema);
}

/**
 * Alarmas a correo. Van en otro tema: lo que llega al del freno apaga la API.
 * Este queda sin política propia, para que CloudWatch pueda publicar.
 */
export function crearAlarmas(
  ambito: Construct,
  correo: string,
  { muertos, worker, freno }: { muertos: IQueue; worker: IFunction; freno: IFunction },
): void {
  const tema = new Topic(ambito, "TemaAlertas");
  // Con `EmailSubscription` el correo acabaría en el id del recurso, que se ve en los registros.
  new Subscription(ambito, "CorreoAlertas", {
    topic: tema,
    protocol: SubscriptionProtocol.EMAIL,
    endpoint: correo,
  });

  const alarma = (nombre: string, metrica: Metric, umbral: number, descripcion: string) =>
    metrica
      .createAlarm(ambito, nombre, {
        alarmDescription: descripcion,
        threshold: umbral,
        evaluationPeriods: 1,
        comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      })
      .addAlarmAction(new SnsAction(tema));

  alarma(
    "AlarmaFreno",
    freno.metricErrors({ statistic: Stats.SUM }),
    0,
    "La función freno falló: la API puede seguir encendida. Revisa el gasto.",
  );
  alarma(
    "AlarmaMuertos",
    muertos.metricApproximateNumberOfMessagesVisible({ statistic: Stats.MAXIMUM }),
    0,
    "Hay mensajes en trabajo-dlq.",
  );
  alarma(
    "AlarmaWorker",
    worker.metricInvocations({ period: Duration.days(1), statistic: Stats.SUM }),
    INVOCACIONES_MAXIMAS_DIA,
    "El worker pasó de 20,000 invocaciones en 24 horas: puede haber un bucle.",
  );
}
