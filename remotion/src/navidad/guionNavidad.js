// Guion del reel de Navidad "con movimiento" (23 dic 2026, ADR-037). Solo datos y cuentas: sin React,
// para probarlo con node:test y para que tools/sonidoNavidad.py saque de aquí los tiempos de los sonidos.
//
// En fácil: aquí dice qué pasa en cada segundo. El chat se ve desde el celular de la clienta: ella escribe a la
// derecha (verde) y el agente del negocio le contesta a la izquierda. Antes de cada respuesta sale "escribiendo…",
// y los chulitos de ella pasan de uno gris a dos grises y luego a dos azules (leído).
//
// En técnico: línea de tiempo declarativa (segundos) + funciones puras que, dado un segundo, dicen el estado de
// cada cosa. El componente de React solo dibuja lo que estas funciones devuelven (mismo segundo = misma imagen).
// Truco para recordarlo: "el guion manda, el dibujo obedece".

const tiempo = require('../kit/tiempo');
const { palabrasDichas } = tiempo;

const FPS = 30;
const DURACION_S = 15;
const TRANSICION_S = 0.32;

const HORA = '24 dic · 9:40 p. m.';

// ticks: [segundo, estado] con 1 = enviado, 2 = entregado, 3 = leído.
const CHAT = [
  { seg: 0.55, texto: 'Hola, ¿tienes cita para el 26?', mio: true, hora: '9:40 p. m.', ticks: [[0.55, 1], [0.85, 2], [1.25, 3]] },
  { seg: 2.55, texto: '¡Hola! Tengo 10 a. m. o 3 p. m. ¿Cuál te sirve?', mio: false, hora: '9:40 p. m.', ticks: [] },
  { seg: 3.3, texto: 'La de las 10, porfa', mio: true, hora: '9:41 p. m.', ticks: [[3.3, 1], [3.55, 2], [3.8, 3]] },
  { seg: 4.7, texto: 'Listo, quedaste el 26 a las 10 a. m. Te recuerdo el día antes.', mio: false, hora: '9:41 p. m.', ticks: [] }
];
const ESCRIBIENDO = [[1.35, 2.55], [3.9, 4.7]];
const SELLO_SEG = 5.05;
const NOTIFICACION = { hasta: 1.1, texto: '¿Tienes cita para el 26?' };

const ESCENAS = [
  { id: 'chat', desde: 0, hasta: 5.75, titulares: [[0, 'Mientras tú cenas el 24…'], [2.9, 'tu agente sigue agendando']] },
  { id: 'familia', desde: 5.75, hasta: 9.4, titulares: [[0.2, 'Tú, con tu familia']],
    lion: [[0, 'feliz'], [1.5, 'sorprendido', { pose: 'telefono' }], [2.2, 'celebrando']] },
  { id: 'recordatorio', desde: 9.4, hasta: 12.2, titulares: [[0, 'Y el 26 no se te olvida nada']],
    tarjetas: [{ titulo: 'Recordatorio', texto: 'Hola, te espero mañana a las 10 a. m.', color: '#e12d37' },
      { titulo: 'Tu calendario', texto: 'Clienta nueva · 26 dic · 10 a. m.', color: '#25d366' }],
    lion: [[0, 'feliz', { pose: 'telefono' }], [1.4, 'picaro', { pose: 'telefono' }]] },
  { id: 'guia', desde: 12.2, hasta: 15, titulares: [[0, '¿Tu negocio trabaja con citas?']],
    lion: [[0, 'picaro'], [1.2, 'celebrando']], boton: 'Comenta GUÍA', debajo: 'Estudios, barberías, consultorios' }
];

const SUBTITULOS = [
  // 25 dic 2026: frases más cortas para que la voz de Lion quepa en su tramo sin montarse en la siguiente.
  [0.2, 2.9, 'Mientras cenas, te piden cita'],
  [3.0, 5.6, 'y tu agente la deja agendada.'],
  [5.9, 9.2, 'Tú disfrutas con tu familia, sin el celular.'],
  [9.5, 12.1, 'Un día antes le recuerda la cita.'],
  [12.4, 14.9, '¿Trabajas con citas? Comenta GUÍA.']
];

/** Escena que se ve en ese segundo (la última si se pasa del final). */
function escenaEn(seg) {
  const s = Math.max(0, seg);
  return ESCENAS.find((e) => s >= e.desde && s < e.hasta) || ESCENAS[ESCENAS.length - 1];
}

/** Estado de los chulitos de un mensaje: 0 si todavía no salió o no es de ella. */
function estadoTick(mensaje, seg) {
  let estado = 0;
  for (const [s, e] of mensaje.ticks) if (seg >= s) estado = e;
  return estado;
}

/** true mientras el agente está "escribiendo…". */
function escribiendoEn(seg) {
  return ESCRIBIENDO.some(([a, b]) => seg >= a && seg < b);
}

/** Mensajes que ya se ven en ese segundo. */
function mensajesVisibles(seg) {
  return CHAT.filter((m) => seg >= m.seg);
}

/** Titular activo de una escena, con cuánto lleva (para animar cada palabra). */
function titularEn(escena, segLocal) {
  return tiempo.titularEn(escena.titulares, segLocal);
}

const duracionEnFrames = () => Math.round(DURACION_S * FPS);

module.exports = {
  FPS, DURACION_S, TRANSICION_S, HORA, CHAT, ESCRIBIENDO, SELLO_SEG, NOTIFICACION, ESCENAS, SUBTITULOS,
  escenaEn, estadoTick, escribiendoEn, mensajesVisibles, palabrasDichas, titularEn, duracionEnFrames
};
