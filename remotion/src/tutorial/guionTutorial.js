// Guion del reel que ENSEÑA (etapa TOFU, "atraer", del embudo ADR-030): 3 cosas que tu WhatsApp Business hace solo
// (23 dic 2026, ADR-038). Solo datos y cuentas: sin React, para probarlo con node:test y para que
// tools/sonidoTutorial.py saque de aquí los tiempos de los sonidos.
//
// En fácil: es un video que le enseña algo útil al dueño de un negocio con citas (estudio, barbería, consultorio)
// para que lo aplique hoy en su WhatsApp Business y siga la cuenta para ver más trucos. No vende nada: así se gana
// la confianza antes de hablarle del agente. Los tres pasos son opciones reales de la app (menú Herramientas):
// mensaje de bienvenida, mensaje de ausencia (con "Fuera del horario comercial") y respuestas rápidas con "/".
//
// En técnico: línea de tiempo declarativa por escenas (segundos locales de cada escena) + funciones puras que pasan
// esos tiempos a segundos del video completo para el sonido. Truco: "el guion manda, el dibujo obedece".
const tiempo = require('../kit/tiempo');

const FPS = 30;
const TRANSICION_S = 0.32;
const LETRAS_POR_SEG = 30;

const NEGOCIO = 'Estudio Lion';
const MENU = ['Perfil de empresa', 'Catálogo', 'Mensaje de bienvenida', 'Mensaje de ausencia', 'Respuestas rápidas', 'Etiquetas'];

const ESCENAS = [
  { id: 'gancho', desde: 0, hasta: 3.2,
    titulares: [[0, '3 cosas que tu WhatsApp hace solo']],
    entrantes: [[0.0, 'Hola, ¿hay cita mañana?'], [0.55, '¿A qué hora abren?'], [1.1, 'Holaaa??']], hora: '11:40 p. m.',
    lion: [[0, 'preocupado'], [1.7, 'idea']] },
  { id: 'bienvenida', desde: 3.2, hasta: 8.2,
    titulares: [[0, '1. Mensaje de bienvenida']],
    toque: { seg: 0.9, fila: 2 }, interruptor: 1.6,
    texto: { desde: 2.0, valor: '¡Hola! Gracias por escribir a Estudio Lion. Ya te comparto los servicios y los horarios.' } },
  { id: 'ausencia', desde: 8.2, hasta: 13.4,
    titulares: [[0, '2. Mensaje de ausencia']],
    toque: null, interruptor: 0.7,
    texto: { desde: 1.0, valor: 'Ya cerramos por hoy. Déjame tu nombre y mañana temprano te agendo.' },
    horarios: ['Enviar siempre', 'Personalizar horario', 'Fuera del horario comercial'], elige: { seg: 3.9, opcion: 2 } },
  { id: 'rapidas', desde: 13.4, hasta: 17.6,
    titulares: [[0, '3. Respuestas rápidas']],
    atajo: { desde: 0.5, valor: '/horario' }, sugerencia: 1.0,
    respuesta: 'Abrimos de lunes a sábado, de 8 a. m. a 6 p. m.', toque: { seg: 1.7 }, enviada: 2.0 },
  { id: 'cierre', desde: 17.6, hasta: 20.6,
    titulares: [[0, 'Guárdalo y hazlo hoy']],
    lion: [[0, 'feliz'], [1.0, 'celebrando']], boton: 'Sígueme para más trucos', debajo: 'Estudios, barberías, consultorios' }
];

const SUBTITULOS = [
  // 25 dic 2026: frases más cortas para que la voz de Lion quepa en su tramo sin montarse en la siguiente.
  [0.15, 3.1, 'Si nadie contesta de noche, el cliente se va.'],
  [3.4, 8.0, 'Uno: en Herramientas activa el mensaje de bienvenida.'],
  [8.4, 13.2, 'Dos: mensaje de ausencia, fuera del horario comercial.'],
  [13.5, 17.5, 'Tres: respuestas rápidas. Escribe barra horario.'],
  [17.8, 20.5, 'Guárdalo y sígueme para más trucos.']
];

const DURACION_S = ESCENAS[ESCENAS.length - 1].hasta;
const escena = (id) => ESCENAS.find((e) => e.id === id);
const duracionEnFrames = () => Math.round(DURACION_S * FPS);

/** Escena que se ve en ese segundo del video. */
function escenaEn(seg) {
  const s = Math.max(0, seg);
  return ESCENAS.find((e) => s >= e.desde && s < e.hasta) || ESCENAS[ESCENAS.length - 1];
}

/** Letras del texto de una escena que ya se escribieron (seg local de la escena). */
function escrito(texto, segLocal) {
  return tiempo.textoEscrito(texto.valor, texto.desde, segLocal, LETRAS_POR_SEG);
}

/** Todo lo que suena, en segundos del video completo: { toques, interruptores, escritura, entrantes, enviados }. */
function momentos() {
  const g = escena('gancho'); const b = escena('bienvenida'); const a = escena('ausencia'); const r = escena('rapidas');
  const tramo = (e, t) => [e.desde + t.desde, e.desde + tiempo.finDeEscritura(t.valor, t.desde, LETRAS_POR_SEG)];
  return {
    entrantes: g.entrantes.map(([s]) => g.desde + s),
    toques: [b.desde + b.toque.seg, a.desde + a.elige.seg, r.desde + r.toque.seg],
    interruptores: [b.desde + b.interruptor, a.desde + a.interruptor],
    escritura: [tramo(b, b.texto), tramo(a, a.texto), tramo(r, r.atajo)],
    enviados: [r.desde + r.enviada],
    cortes: ESCENAS.slice(1).map((e) => e.desde),
    cierre: escena('cierre').desde
  };
}

module.exports = {
  FPS, TRANSICION_S, LETRAS_POR_SEG, NEGOCIO, MENU, ESCENAS, SUBTITULOS, DURACION_S,
  escena, escenaEn, escrito, momentos, duracionEnFrames
};
