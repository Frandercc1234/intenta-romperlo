# Infraestructura

Dos stacks de CDK, en `us-east-2`:

- `IntentaRomperlo`: API, colas, funciones, tabla, presupuesto, freno y alarmas.
- `IntentaRomperloDespliegue`: la entrada de GitHub Actions a AWS con OIDC, sin claves.

## Probar sin cuenta de AWS

`synth` y las pruebas no usan credenciales. Hacen falta dos variables; en PowerShell:

```
$env:CORREO_ALERTAS="alertas@example.com"; $env:WEB_ORIGIN="http://localhost:5173"
npm test -w infra
npm run cdk -w infra -- synth --quiet
```

## Si se borra el stack

La tabla y los grupos de registros se borran con él.

- Lo que hay en la tabla caduca en 24 horas. Lo único que se pierde de verdad es el contador público.
- Si se conservaran, quedarían huérfanos: la tabla seguiría ocupando las 25 unidades gratis, y el
  siguiente despliegue fallaría porque ya existe una tabla con ese nombre.
- Para que no se borre por accidente, los dos stacks tienen protección contra terminación. Borrarlos
  exige quitarla antes, a propósito.

## Freno

Cuando el gasto llega al 100 % del presupuesto, la función `freno` apaga la dirección pública de la
API. La cola sigue procesando lo que ya tenía. Para encenderla, después de revisar el gasto, en
PowerShell y con la salida `ApiId` del despliegue:

```
$env:API_ID="<ApiId>"; npm run freno:quitar
```

## Si el worker entra en bucle

La alarma de invocaciones avisa, pero no detiene nada, y el freno apaga la API, no la cola. Para
pararlo, desactiva el disparador de la cola:

```
aws lambda list-event-source-mappings --region us-east-2
aws lambda update-event-source-mapping --region us-east-2 --uuid <UUID> --no-enabled
```

## Despliegue continuo

`.github/workflows/deploy.yml` corre cuando el CI de un push a `main` queda en verde. Despliega ese
commit, solo `IntentaRomperlo`, y después corre las pruebas contra la web publicada.

`IntentaRomperloDespliegue` se despliega a mano: el flujo no lo toca. Ojo: el rol de GitHub llega a
los roles de `cdk bootstrap`, que pueden cambiar cualquier cosa de la cuenta. Lo que protege es que
nada entra a `main` sin pull request y CI.

Con el freno puesto, el flujo falla antes de desplegar. Después de `npm run freno:quitar`, se repite
desde Actions con "Re-run failed jobs".

GitHub apaga la prueba diaria tras 60 días sin actividad en el repo; se reactiva desde Actions.

GitHub necesita los secretos `AWS_ROLE_ARN`, `AWS_ACCOUNT_ID` y `CORREO_ALERTAS`, y las variables
`WEB_ORIGIN` y `E2E_URL`.
