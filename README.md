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

Las skills del proyecto se restauran con `npx skills experimental_install`.
