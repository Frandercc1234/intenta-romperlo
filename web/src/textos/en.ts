import type { Textos } from "./tipos.ts";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const en: Textos = {
  titulo: "Try to break it",
  frase: "Make it lose a booking or charge twice.",
  idioma: "Language",
  elige: "Pick your sabotage",
  mira: "Watch what happens",
  quitar: "Remove defenses",
  quitarQue: "The same attack on an unprotected system.",
  conDefensas: "Defenses on",
  sinDefensas: "No defenses",
  tour: "Catamaran, US$85",
  atacar: "Book and attack",
  sinAtacar: "Book without attacking",
  reservando: "Booking",
  cupos: (n) => `${n} of 10 ${plural(n, "seat", "seats")} left`,
  vacio: "Pick a sabotage and book. You can also book without attacking.",
  listo: "The attack is ready. Press Book and attack.",
  otraPestana: "(opens in a new tab)",
  autor: {
    texto:
      "Built by Frander Centeno, full stack developer in Costa Rica. Open to full stack roles.",
    cv: "See my CV",
    urlCv: "https://frandercenteno.vercel.app/cv/CV_Frander_Centeno_EN.pdf",
  },
  verCodigo: "See the code",
  verPrueba: "See the test",
  banco: "What the bank charged",
  sinCobros: "No charges yet.",
  registro: "See the full log",
  letrero: {
    ataques: (n, reservas, total) =>
      `${plural(n, "attack", "attacks")} in ${reservas} ${plural(total, "booking", "bookings")}`,
    cobrosDobles: (n) => plural(n, "double charge", "double charges"),
    reservasPerdidas: (n) => plural(n, "lost booking", "lost bookings"),
  },
  pasos: { cupo: "Seat", cobro: "Payment", guia: "Guide", aviso: "Notification" },
  estadoPaso: {
    pend: "Pending",
    curso: "In progress",
    ok: "Done",
    mal: "Failed",
    espera: "On hold",
    deshecho: "Released",
  },
  intento: (n) => `Attempt ${n} of 3`,
  sabotajes: {
    DOBLE_CLIC: {
      nombre: "Double-click pay",
      que: "I send the same purchase twice, at the same time.",
    },
    COBRO_CAE: {
      nombre: "Kill the payment",
      que: "The bank charges, but its answer never arrives.",
    },
    AVISOS_APAGADOS: {
      nombre: "Switch off notifications",
      que: "The confirmation cannot go out.",
    },
  },
  comprobante: {
    numero: (n) => `Charge ${n}`,
    cobrado: "Charged",
    deMas: "Extra",
    sinDevolver: "Not refunded",
    devuelto: "Refunded",
  },
  eventos: {
    RESERVA_CREADA: () => "The booking arrived.",
    PETICION_REPETIDA: () => "The same purchase arrived again.",
    CUPO_APARTADO: () => "Seat held.",
    SIN_CUPO: () => "No seats were left.",
    COBRO_HECHO: () => "The bank confirmed the charge.",
    COBRO_REPETIDO_EVITADO: () => "The second purchase had the same key. No new charge.",
    COBRO_SIN_RESPUESTA: (i) =>
      i < 3
        ? `The bank did not answer. Retrying in ${i * 2} seconds.`
        : "The bank did not answer for the third time.",
    COMPENSACION_INICIADA: () => "Nobody knows if it charged. Undoing everything.",
    DINERO_DEVUELTO: () => "The money went back to the customer.",
    CUPO_LIBERADO: () => "The seat is free again.",
    GUIA_CONFIRMADO: () => "The guide confirmed. The booking is safe.",
    AVISO_FALLO: (i) =>
      i < 3
        ? `The notification could not go out. Retrying in ${i * 2} seconds.`
        : "The notification could not go out for the third time.",
    AVISO_EN_ESPERA: () => "The notification is stored until you switch it on.",
    AVISOS_ENCENDIDOS: () => "Notifications on.",
    AVISO_ENVIADO: () => "The customer got the confirmation.",
    RESERVA_ABANDONADA: () => "The system gave up. Nobody returned the money.",
    AVISO_PERDIDO: () => "The notification failed once and was lost.",
  },
  contando: "Counting the damage.",
  mensajes: {
    CONFIRMADA_AVISO_ENVIADO: () => "The booking went through, with a single charge.",
    CONFIRMADA_AVISO_EN_ESPERA: () =>
      "The booking is safe. The notification is waiting for you to switch it on.",
    CANCELADA_COBRO: () => "The bank never answered. The money went back and the seat is free.",
    CANCELADA_SIN_COBRO: () => "The bank never answered. Nothing was charged and the seat is free.",
    CANCELADA_SIN_CUPO: () => "No seats were left, so nothing was charged.",
    COBRO_REPETIDO: (n) => `You broke it. There ${plural(n, "was 1 charge", `were ${n} charges`)}.`,
    DINERO_SIN_DEVOLVER: (n) =>
      `You broke it. ${n} ${plural(n, "charge", "charges")}, no refund and no booking.`,
    AVISO_PERDIDO: () => "The booking exists, but the customer never found out.",
    SIN_SABOTAJE_CON_SUERTE: () => "Everything went fine, by luck. Try a sabotage.",
  },
  notaSin:
    "This is how a system without these protections fails. The money is simulated and does not count above.",
  repetirConDefensas: "Turn defenses on and repeat",
  verSinDefensas: "See it without defenses",
  otraVez: "Try again",
  encender: "Switch notifications on",
  reintentar: "Try again",
  comparacion: {
    titulo: "Same attack, two outcomes",
    sin: "Without defenses",
    con: "With defenses",
    cobros: "Charges",
    devueltos: "Refunds",
    reserva: "Booking",
    aviso: "Notification",
    reservas: { perdida: "Lost", cancelada: "Cancelled at no cost", confirmada: "Confirmed" },
    avisos: { ok: "Sent", espera: "On hold", mal: "Lost", no: "Not needed" },
  },
  problemas: {
    red: { texto: "Could not connect. Try again.", boton: "Try again" },
    limite: { texto: "You used your 20 attempts.", boton: "Start over" },
    cupos: { texto: "This tour has no seats left.", boton: "Start over" },
    lento: { texto: "This is taking longer than usual.", boton: "Check again" },
    pausadaSinLeer: {
      texto: "The demo was paused. Your booking was sent, but we could not read its state.",
      boton: "Check again",
    },
    pausada: {
      texto: "The demo was paused. Above is the last state we read from your booking.",
      boton: "Check again",
    },
  },
  pausa: {
    titulo: "The demo is paused",
    texto: "Booking is not available right now. See below how it defends itself.",
    video: {
      nombre: "Video of the demo running",
      texto:
        "A 40 second video with no sound. With a double click and a killed payment, the system without defenses charges 6 times and books nothing. With defenses, the same attack charges once and returns the money.",
    },
  },
  como: {
    titulo: "How it defends itself",
    defensas: [
      {
        titulo: "One key per purchase",
        texto:
          "Every purchase carries a unique key. If it arrives twice, the bank recognizes it and does not charge again.",
      },
      {
        titulo: "Undo what was left halfway",
        texto:
          "If the bank fails to answer three times, the system returns the money and frees the seat. A late charge finds that mark and does not go through.",
      },
      {
        titulo: "Nothing gets lost on the way",
        texto:
          "Each step travels in a queue that delivers it again if something fails. An hourly check picks up anything stuck.",
      },
    ],
    ruta: [
      { nombre: "Your browser", con: "React" },
      { nombre: "API", con: "API Gateway and Lambda" },
      { nombre: "Queue", con: "SQS" },
      { nombre: "Worker", con: "Lambda, one step at a time" },
      { nombre: "Simulated bank", con: "Lambda and DynamoDB" },
    ],
  },
  pie: {
    legal: "Payments and the tour are simulated. The failures happen on the server.",
    codigo: "Code on GitHub",
    portafolio: "Frander Centeno's portfolio",
  },
};
