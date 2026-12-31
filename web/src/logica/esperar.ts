export const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));
