# Intenta romperlo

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
`humo:local`, en otra terminal, corre los 8 casos de la sección 13 contra esa API.

```
npm run dev:api
npm run humo:local
```

La web va en otra terminal, con `dev:api` corriendo, en http://localhost:5173:

```
npm run dev
```

Las skills del proyecto se restauran con `npx skills experimental_install`.
