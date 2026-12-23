// Guion del video "mi historia" de Lion para Remotion (ADR-031).
// Cada toma dura 3 s (regla de Johan: cambiar de toma cada 3 s para que la
// gente no se aburra). Solo datos: sin React, para poder probarlo con node:test.
// Las cifras son las de la prueba social ya aprobada (estudio de pilates:
// 96 mensajes, 15 chats, 7 días). El gancho le habla al dueño de negocio que
// mira el video, no en primera persona.

const FPS = 30;
const SEGUNDOS_TOMA = 3;

const GANCHO = { tipo: 'gancho', texto: '¿Tu negocio se para si tú no estás?', resalta: 'se para' };

const CORTO = [
  GANCHO,
  { tipo: 'chat', texto: 'No contestas a tiempo y el cliente se va', mensajes: [
    { de: 'cliente', texto: '¿Tienen cita para hoy?', hora: '9:12 p. m.' },
    { de: 'cliente', texto: '¿Hola?', hora: '9:40 p. m.' },
    { de: 'cliente', texto: 'Mejor busco otro lugar', hora: '10:05 p. m.' }
  ] },
  { tipo: 'lion', texto: 'Yo vivía igual. Por eso hice un asistente para WhatsApp', pose: 'tel' },
  { tipo: 'contador', numero: 96, texto: 'mensajes respondidos a un estudio de pilates' },
  { tipo: 'chats', numero: 15, texto: 'en 15 chats, en solo 7 días' },
  { tipo: 'cta', texto: 'Comenta GUÍA', subtexto: 'y te cuento cómo lo hice' }
];

const LARGO = [
  GANCHO,
  { tipo: 'reloj', texto: 'Si no estás, nada se mueve' },
  CORTO[1],
  { tipo: 'playa', texto: '¿Viajar? El negocio se queda quieto', gris: true },
  { tipo: 'lista', titulo: '¿Te pasa?', items: ['Te escriben de noche', 'En hora pico no das abasto'] },
  { tipo: 'lista', titulo: 'Y el miedo de siempre', items: ['"La tecnología es complicada"', '"Eso es para empresas grandes"'] },
  { tipo: 'lion', texto: 'Yo vivía igual. Estudié desarrollo e hice lo que sé hacer', pose: 'saludo' },
  { tipo: 'chat', texto: 'Un asistente que responde y agenda por ti', mensajes: [
    { de: 'cliente', texto: '¿Tienen cita mañana?', hora: '9:12 p. m.' },
    { de: 'asistente', texto: 'Sí, a las 7 a. m. o 6 p. m. ¿Cuál te sirve?', hora: '9:12 p. m.' },
    { de: 'cliente', texto: 'A las 6, gracias', hora: '9:13 p. m.' },
    { de: 'asistente', texto: 'Listo, quedaste agendada', hora: '9:13 p. m.' }
  ] },
  { tipo: 'frase', texto: 'Sin cambiar de número. Sin sistemas complicados.', resalta: 'Sin cambiar de número.' },
  CORTO[3],
  CORTO[4],
  { tipo: 'playa', texto: 'Por eso aquí verás viajes... y cómo los hago posibles', gris: false },
  { tipo: 'frase', texto: 'No buscaba otro empleo. Buscaba LIBERTAD.', resalta: 'LIBERTAD.' },
  { tipo: 'lion', texto: '¿Tienes negocio? Que siga atendiendo aunque no estés', pose: 'tel' },
  CORTO[5]
];

const VERSIONES = { corto: CORTO, largo: LARGO };

function framesPorToma(fps = FPS) {
  return SEGUNDOS_TOMA * fps;
}

function duracionEnFrames(version, fps = FPS) {
  const tomas = VERSIONES[version];
  if (!tomas) throw new Error(`Versión desconocida: ${version}`);
  return tomas.length * framesPorToma(fps);
}

// Qué toma se ve en un frame dado y cuántos frames lleva dentro de ella.
function tomaEnFrame(version, frame, fps = FPS) {
  const tomas = VERSIONES[version];
  if (!tomas) throw new Error(`Versión desconocida: ${version}`);
  const largoToma = framesPorToma(fps);
  const indice = Math.min(Math.max(Math.floor(frame / largoToma), 0), tomas.length - 1);
  return { indice, toma: tomas[indice], frameLocal: frame - indice * largoToma };
}

module.exports = { FPS, SEGUNDOS_TOMA, VERSIONES, framesPorToma, duracionEnFrames, tomaEnFrame };
