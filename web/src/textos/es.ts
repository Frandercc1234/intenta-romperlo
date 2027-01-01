import type { Textos } from "./tipos.ts";

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

export const es: Textos = {
  titulo: "Intenta romperlo",
  frase: "Haz que pierda una reserva o cobre dos veces.",
  idioma: "Idioma",
  elige: "Elige tu sabotaje",
  mira: "Mira qué pasa",
  quitar: "Quitar defensas",
  quitarQue: "El mismo ataque contra un sistema sin protección.",
  conDefensas: "Con defensas",
  sinDefensas: "Sin defensas",
  tour: "Catamarán, US$85",
  atacar: "Reservar y atacar",
  sinAtacar: "Reservar sin atacar",
  reservando: "Reservando",
  cupos: (n) => plural(n, "Queda 1 de 10 cupos", `Quedan ${n} de 10 cupos`),
  vacio: "Elige un sabotaje y reserva. También puedes reservar sin atacar.",
  listo: "El ataque está listo. Pulsa Reservar y atacar.",
  otraPestana: "(se abre en otra pestaña)",
  autor: {
    texto:
      "Lo construyó Frander Centeno, desarrollador full stack en Costa Rica. Abierto a ofertas.",
    cv: "Ver mi CV",
    urlCv: "https://frandercenteno.vercel.app/cv/CV_Frander_Centeno_ES.pdf",
  },
  verCodigo: "Ver el código",
  verPrueba: "Ver la prueba",
  banco: "Lo que cobró el banco",
  sinCobros: "Todavía no hay cobros.",
  registro: "Ver el registro completo",
  letrero: {
    ataques: (n, reservas, total) =>
      `${plural(n, "ataque", "ataques")} en ${reservas} ${plural(total, "reserva", "reservas")}`,
    cobrosDobles: (n) => plural(n, "cobro doble", "cobros dobles"),
    reservasPerdidas: (n) => plural(n, "reserva perdida", "reservas perdidas"),
  },
  pasos: { cupo: "Cupo", cobro: "Cobro", guia: "Guía", aviso: "Aviso" },
  estadoPaso: {
    pend: "Pendiente",
    curso: "En curso",
    ok: "Hecho",
    mal: "Falló",
    espera: "En espera",
    deshecho: "Liberado",
  },
  intento: (n) => `Intento ${n} de 3`,
  sabotajes: {
    DOBLE_CLIC: {
      nombre: "Doble clic al pagar",
      que: "Mando la misma compra dos veces, al mismo tiempo.",
    },
    COBRO_CAE: { nombre: "Tumbar el cobro", que: "El banco cobra, pero su respuesta nunca llega." },
    AVISOS_APAGADOS: { nombre: "Apagar los avisos", que: "La confirmación no puede salir." },
  },
  comprobante: {
    numero: (n) => `Cobro ${n}`,
    cobrado: "Cobrado",
    deMas: "De más",
    sinDevolver: "Sin devolver",
    devuelto: "Devuelto",
  },
  eventos: {
    RESERVA_CREADA: () => "Llegó la reserva.",
    PETICION_REPETIDA: () => "Llegó la misma compra otra vez.",
    CUPO_APARTADO: () => "Cupo apartado.",
    SIN_CUPO: () => "No quedaban cupos.",
    COBRO_HECHO: () => "El banco confirmó el cobro.",
    COBRO_REPETIDO_EVITADO: () => "La segunda compra traía la misma clave. No se cobró de nuevo.",
    COBRO_SIN_RESPUESTA: (i) =>
      i < 3
        ? `El banco no contestó. Reintento en ${i * 2} segundos.`
        : "El banco no contestó por tercera vez.",
    COMPENSACION_INICIADA: () => "No se sabe si cobró. Se deshace todo.",
    DINERO_DEVUELTO: () => "El dinero volvió al cliente.",
    CUPO_LIBERADO: () => "El cupo quedó libre otra vez.",
    GUIA_CONFIRMADO: () => "El guía confirmó. La reserva está firme.",
    AVISO_FALLO: (i) =>
      i < 3
        ? `El aviso no pudo salir. Reintento en ${i * 2} segundos.`
        : "El aviso no pudo salir por tercera vez.",
    AVISO_EN_ESPERA: () => "El aviso queda guardado hasta que lo enciendas.",
    AVISOS_ENCENDIDOS: () => "Avisos encendidos.",
    AVISO_ENVIADO: () => "El cliente recibió su confirmación.",
    RESERVA_ABANDONADA: () => "El sistema se rindió. Nadie devolvió el dinero.",
    AVISO_PERDIDO: () => "El aviso falló una vez y se perdió.",
  },
  contando: "Contando el daño.",
  mensajes: {
    CONFIRMADA_AVISO_ENVIADO: () => "La reserva llegó completa, con un solo cobro.",
    CONFIRMADA_AVISO_EN_ESPERA: () => "La reserva está firme. El aviso espera a que lo enciendas.",
    CANCELADA_COBRO: () => "No hubo respuesta del banco. El dinero volvió y el cupo quedó libre.",
    CANCELADA_SIN_COBRO: () => "El banco nunca contestó. No se cobró nada y el cupo quedó libre.",
    CANCELADA_SIN_CUPO: () => "No quedaban cupos, así que no se cobró nada.",
    COBRO_REPETIDO: (n) => `Lo rompiste. Hubo ${n} ${plural(n, "cobro", "cobros")}.`,
    DINERO_SIN_DEVOLVER: (n) =>
      `Lo rompiste. ${n} ${plural(n, "cobro", "cobros")}, nada devuelto y ninguna reserva.`,
    AVISO_PERDIDO: () => "La reserva existe, pero el cliente nunca se enteró.",
    SIN_SABOTAJE_CON_SUERTE: () => "Todo salió bien, por suerte. Prueba con un sabotaje.",
  },
  notaSin:
    "Así falla un sistema sin estas protecciones. El dinero es simulado y no suma al contador.",
  repetirConDefensas: "Encender defensas y repetir",
  verSinDefensas: "Ver qué pasa sin defensas",
  otraVez: "Intentar otra vez",
  encender: "Encender avisos",
  reintentar: "Intentar de nuevo",
  comparacion: {
    titulo: "El mismo ataque, dos resultados",
    sin: "Sin defensas",
    con: "Con defensas",
    cobros: "Cobros",
    devueltos: "Devueltos",
    reserva: "Reserva",
    aviso: "Aviso",
    reservas: { perdida: "Perdida", cancelada: "Cancelada sin costo", confirmada: "Confirmada" },
    avisos: { ok: "Enviado", espera: "En espera", mal: "Perdido", no: "No hizo falta" },
  },
  problemas: {
    red: { texto: "No pude conectar. Intenta de nuevo.", boton: "Intentar de nuevo" },
    limite: { texto: "Usaste tus 20 intentos.", boton: "Empezar de cero" },
    cupos: { texto: "Ya no quedan cupos en este tour.", boton: "Empezar de cero" },
    lento: { texto: "Está tardando más de lo normal.", boton: "Volver a consultar" },
    pausadaSinLeer: {
      texto: "La demo se pausó. Tu reserva se envió, pero no se alcanzó a leer su estado.",
      boton: "Volver a consultar",
    },
    pausada: {
      texto: "La demo se pausó. Arriba está lo último que se leyó de tu reserva.",
      boton: "Volver a consultar",
    },
  },
  pausa: {
    titulo: "La demo está en pausa",
    texto: "No se puede reservar en este momento. Abajo puedes ver cómo se defiende.",
    video: {
      nombre: "Video de la demo en funcionamiento",
      texto:
        "Video de 40 segundos, en inglés y sin audio. Con doble clic y el cobro caído, sin defensas se cobra 6 veces y no queda reserva. Con defensas, el mismo ataque cobra una vez y devuelve el dinero.",
    },
  },
  como: {
    titulo: "Cómo se defiende",
    defensas: [
      {
        titulo: "Una clave por compra",
        texto:
          "Cada compra lleva una clave única. Si llega dos veces, el banco la reconoce y no cobra de nuevo.",
      },
      {
        titulo: "Deshacer lo que quedó a medias",
        texto:
          "Si el banco no contesta tres veces, el sistema devuelve el dinero y libera el cupo. Un cobro atrasado encuentra esa marca y no pasa.",
      },
      {
        titulo: "Nada se pierde en el camino",
        texto:
          "Cada paso viaja en una cola que lo entrega otra vez si algo falla. Una revisión cada hora retoma lo que quedó atascado.",
      },
    ],
    ruta: [
      { nombre: "Tu navegador", con: "React" },
      { nombre: "API", con: "API Gateway y Lambda" },
      { nombre: "Cola", con: "SQS" },
      { nombre: "Trabajador", con: "Lambda, un paso a la vez" },
      { nombre: "Banco simulado", con: "Lambda y DynamoDB" },
    ],
  },
  pie: {
    legal: "Los pagos y el tour son simulados. Los fallos ocurren en el servidor.",
    codigo: "Código en GitHub",
    portafolio: "Portafolio de Frander Centeno",
  },
};
