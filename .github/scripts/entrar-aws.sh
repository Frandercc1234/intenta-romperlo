#!/usr/bin/env bash
# Entra a AWS con el token OIDC del trabajo, sin claves guardadas.
# No se usa `aws-actions/configure-aws-credentials` porque siempre imprime el id del rol
# asumido (AROA…), y de ese id se puede calcular el número de cuenta.
set -euo pipefail

token=$(curl -sSf -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
  "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=sts.amazonaws.com" | jq -er .value)
echo "::add-mask::$token"

# Solo las credenciales: el resto de la respuesta lleva el id del rol y el ARN.
credenciales=$(aws sts assume-role-with-web-identity --region us-east-2 \
  --role-arn "$AWS_ROLE_ARN" --role-session-name GitHubActions --web-identity-token "$token" \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text)
read -r AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN <<<"$credenciales"
# El id de la clave también delata la cuenta: se ocultan los tres.
echo "::add-mask::$AWS_ACCESS_KEY_ID"
echo "::add-mask::$AWS_SECRET_ACCESS_KEY"
echo "::add-mask::$AWS_SESSION_TOKEN"
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN

cuenta=$(aws sts get-caller-identity --region us-east-2 --query Account --output text)
if [ "$cuenta" != "$AWS_ACCOUNT_ID" ]; then
  echo "::error::El rol es de otra cuenta: no se sigue."
  exit 1
fi

# Para los pasos siguientes del mismo trabajo.
{
  echo "AWS_ACCESS_KEY_ID=$AWS_ACCESS_KEY_ID"
  echo "AWS_SECRET_ACCESS_KEY=$AWS_SECRET_ACCESS_KEY"
  echo "AWS_SESSION_TOKEN=$AWS_SESSION_TOKEN"
  echo "AWS_REGION=us-east-2"
  echo "AWS_DEFAULT_REGION=us-east-2"
} >>"$GITHUB_ENV"
