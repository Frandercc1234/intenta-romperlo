# Intenta romperlo

[![CI](https://github.com/Frandercc1234/intenta-romperlo/actions/workflows/ci.yml/badge.svg)](https://github.com/Frandercc1234/intenta-romperlo/actions/workflows/ci.yml)

Demo pública de reservas que el visitante sabotea: doble clic, cobro sin respuesta y avisos
apagados. Los pagos y el tour son simulados. Los fallos ocurren en el servidor.

En construcción.

## Requisitos

- Node.js 24
- Docker (para DynamoDB Local)

## Comandos

```
npm ci
npm run lint
npm run typecheck
npm test
docker compose up -d
npm run db:crear
npm run test:integracion -w backend
```

## Modo local

`dev:api` levanta DynamoDB Local, la API, el worker y el proveedor en http://localhost:3000.
`humo:local`, en otra terminal, corre contra esa API los 8 casos: sin sabotaje y cada sabotaje, con y sin defensas.

```
npm run dev:api
npm run humo:local
```

La web va en otra terminal, con `dev:api` corriendo, en http://localhost:5173:

```
npm run dev
```

Pruebas de punta a punta, en Chromium de escritorio y móvil. La primera vez hay que descargar el
navegador. `e2e` levanta DynamoDB Local, la API y el build de la web, y al terminar los apaga; los
puertos 3000 y 5173 tienen que estar libres. Si se cierra la ventana a mitad de una corrida,
DynamoDB Local puede quedar encendido: `docker compose stop`. `e2e:prod` prueba una web ya publicada, en `E2E_URL`.

```
npx playwright install chromium
npm run e2e
npm run e2e:prod
```

## Infraestructura

AWS CDK, en [infra/](infra/README.md). `synth` y sus pruebas corren sin cuenta de AWS.
