#!/usr/bin/env bash
# Corta el despliegue si el freno está puesto: desplegar podría volver a encender la API.
# El freno se ve en la configuración de la API, no en sus respuestas: una API rota
# sigue con la dirección encendida y sí se puede publicar el arreglo.
# Ante cualquier duda (un error al leer), no se despliega.
set -euo pipefail

export AWS_DEFAULT_REGION=us-east-2

cuenta=$(aws sts get-caller-identity --query Account --output text)
# El rol de GitHub solo puede asumir los roles de `cdk bootstrap`; este solo lee.
credenciales=$(aws sts assume-role \
  --role-arn "arn:aws:iam::${cuenta}:role/cdk-hnb659fds-lookup-role-${cuenta}-us-east-2" \
  --role-session-name revisar-freno \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' \
  --output text)
read -r AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN <<<"$credenciales"
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
echo "::add-mask::$AWS_ACCESS_KEY_ID"
echo "::add-mask::$AWS_SECRET_ACCESS_KEY"
echo "::add-mask::$AWS_SESSION_TOKEN"

api=$(aws cloudformation describe-stacks --stack-name IntentaRomperlo \
  --query "Stacks[0].Outputs[?OutputKey=='ApiId'].OutputValue" --output text)
apagada=$(aws apigatewayv2 get-api --api-id "$api" \
  --query DisableExecuteApiEndpoint --output text)

case "$apagada" in
  False) echo "Freno sin poner: se puede desplegar." ;;
  True)
    echo "::error::El freno está puesto: no se despliega. Revisa el gasto, corre 'npm run freno:quitar' y repite este flujo."
    exit 1
    ;;
  *)
    echo "::error::No pude leer si el freno está puesto: no se despliega."
    exit 1
    ;;
esac
