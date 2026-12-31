import { fileURLToPath } from "node:url";
import { Duration, RemovalPolicy } from "aws-cdk-lib";
import { Role, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { Architecture, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, type NodejsFunctionProps } from "aws-cdk-lib/aws-lambda-nodejs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

export interface PropsFuncion extends NodejsFunctionProps {
  /** Ruta del handler dentro de backend/src. */
  codigo: string;
  segundos: number;
}

/**
 * Una Lambda con su rol y su grupo de registros. El rol no usa la política gestionada de AWS,
 * que deja escribir en cualquier grupo: solo puede escribir en el suyo.
 */
export function crearFuncion(
  ambito: Construct,
  nombre: string,
  { codigo, segundos, ...props }: PropsFuncion,
): NodejsFunction {
  const registros = new LogGroup(ambito, `${nombre}Registros`, {
    retention: RetentionDays.TWO_WEEKS,
    removalPolicy: RemovalPolicy.DESTROY,
  });
  const rol = new Role(ambito, `${nombre}Rol`, {
    assumedBy: new ServicePrincipal("lambda.amazonaws.com"),
  });
  registros.grantWrite(rol);

  return new NodejsFunction(ambito, nombre, {
    entry: `${RAIZ}backend/src/${codigo}`,
    projectRoot: RAIZ,
    depsLockFilePath: `${RAIZ}package-lock.json`,
    runtime: Runtime.NODEJS_24_X,
    architecture: Architecture.ARM_64,
    memorySize: 512,
    timeout: Duration.seconds(segundos),
    role: rol,
    logGroup: registros,
    // El SDK va dentro del paquete: corre la versión fijada en package-lock.json.
    bundling: { bundleAwsSDK: true, minify: true },
    ...props,
  });
}
