const { geminiModel } = require('../aiModel');
const { cargarPersonalidad } = require('./personalidad');
const { agenteBranding } = require('../branding/agenteBranding');
const pruebaSocial = require('./pruebaSocial');
const lecciones = require('./lecciones');

/**
 * Guionista del video del día: convierte un video viral (y su explicación) en el titular y el texto que dice el
 * león o tu avatar.
 *
 * En fácil: el buscador dice "este video pegó porque habla de clientes que faltan, en formato POV". El guionista
 * escribe un video NUEVO sobre ese mismo tema para tu agente de citas, corto (unos 15 a 20 segundos leído) y con
 * el cierre "síguenos para aprender más y comenta CITAS" (regla de Johan desde el 29 dic 2026). No copia el video de otro: toma la idea, no las palabras.
 *
 * Técnico: `guionSimulado` son plantillas por tema (pruebas y modo sin IA). `geminiGuionista` pide JSON a Gemini
 * solo con ALLOW_REAL_AI=1. Regla del ecosistema: la IA no inventa cifras. Los únicos números permitidos son los de
 * la prueba social real (pruebaSocial.js); un guion con cualquier otro número se rechaza y se usa la plantilla.
 * Con el banco de ganchos (ADR-016) el titular toma el TIPO de gancho que más rinde (pregunta, error común, POV...).
 * Desde el 21 dic 2026 también lee las lecciones de los videos ya medidos (lecciones.js, ADR-030): no usa un tipo de
 * gancho que una lección dijo evitar (la historia en primera persona) y la IA recibe esas lecciones en el prompt.
 */

// 29 dic 2026, Johan: en todos los videos, que nos sigan para aprender más y que comenten CITAS.
const CTA = 'Síguenos para aprender más y comenta CITAS.';
const MAX_PALABRAS = 50;

// Plantillas en la voz de Johan (el león habla como él: cercano, en primera persona, desde su experiencia).
const PLANTILLAS = {
  'agenda y citas': {
    titular: '¿Tu agenda depende de que contestes a tiempo?',
    texto: `Mientras atiendes, te escriben para pedir cita y nadie contesta. ${pruebaSocial.frasePruebaSocial()} Muestra los horarios libres y deja la cita lista.`
  },
  'contestar WhatsApp': {
    titular: '¿Cuántas citas pierdes por contestar tarde?',
    texto: `Si contestas el WhatsApp a las nueve de la noche, ese cliente ya agendó con otro. ${pruebaSocial.frasePruebaSocial()} Responde al instante, de día y de noche.`
  },
  'clientes que faltan': {
    titular: 'El cliente que no llega también cuesta',
    texto: 'Un cupo vacío es plata que no vuelve. Mi agente le recuerda la cita a tu cliente el día antes, y si no puede venir, le ofrece otro horario. Tú solo atiendes.'
  },
  'trabajar solo': {
    titular: '¿Atiendes, cobras y contestas tú solo?',
    texto: 'Yo también trabajo solo, y sé lo que es no dar abasto. No necesitas una recepcionista: mi agente contesta el WhatsApp y agenda mientras tú te enfocas en tu cliente.'
  },
  'día a día del negocio': {
    titular: 'Así se ve un día sin perseguir mensajes',
    texto: 'Desde donde esté, incluso viajando, el negocio sigue agendando. Abres en la mañana y las citas ya están confirmadas. Eso hace el agente que instalo en tu WhatsApp.'
  }
};
// Etapa "atraer" del embudo (ADR-030): tutorial práctico que se aplica hoy. Son opciones reales de WhatsApp Business
// (Herramientas para la empresa: mensaje de bienvenida, mensaje de ausencia y respuestas rápidas). Sin cifras.
const PLANTILLA_TUTORIAL = {
  titular: 'Configura esto hoy en tu WhatsApp Business',
  texto: 'Entra a Herramientas para la empresa. Primero, mensaje de bienvenida con tus servicios. Segundo, mensaje de ausencia para la noche. Tercero, respuestas rápidas con tus horarios. Guárdalo y hazlo hoy.'
};
const PLANTILLA_BASE = {
  titular: '¿Tu negocio vive pegado al WhatsApp?',
  texto: 'Llevo más de quince años en tecnología y hoy ayudo a negocios pequeños a no perder clientes. Mi agente contesta, muestra los horarios libres y agenda la cita por ti.'
};

// Titular según el tipo de gancho que más está ganando en el banco (ADR-016). Es la ESTRUCTURA del gancho dicha con
// las palabras de Lion; nunca la frase de otro. Sin cifras (la regla del guion las rechaza).
const TITULAR_POR_TIPO = {
  pov: 'POV: es de noche y otra vez te piden cita',
  error_comun: 'El error que te hace perder citas',
  secreto: 'Lo que nadie te dice de tu WhatsApp',
  lista: 'Tres cosas que tu WhatsApp debería hacer solo',
  antes_despues: 'Antes contestaba todo; ahora mi agente agenda',
  historia: 'Yo también perdía clientes por contestar tarde',
  como_hacer: 'Cómo agendar citas sin soltar a tu cliente'
};

/**
 * Cambia el titular de la plantilla por uno con el tipo de gancho ganador. Sin gancho (o tipo pregunta) no cambia, y
 * tampoco si una lección dijo evitar ese tipo: la plantilla ya pregunta por el dolor del que mira.
 */
function conGancho(plantilla, gancho) {
  const tit = gancho && lecciones.tipoPermitido(gancho.tipo) && TITULAR_POR_TIPO[gancho.tipo];
  return tit ? { ...plantilla, titular: tit } : plantilla;
}

function palabras(texto) {
  return String(texto || '').trim().split(/\s+/).filter(Boolean).length;
}

/** El guion final siempre cierra con la llamada a la acción y sin cifras. */
function validarGuion(g, { permitidos = pruebaSocial.numerosPermitidos() } = {}) {
  const titular = String(g && g.titular || '').trim();
  const texto = String(g && g.texto || '').trim();
  if (!titular || !texto) throw new Error('el guion vino sin titular o sin texto');
  const inventados = (`${titular} ${texto}`.match(/\d+(?:[.,]\d+)*/g) || []).filter((n) => !permitidos.has(n));
  if (inventados.length) throw new Error(`el guion trae cifras que no son del caso real (${inventados.join(', ')}) y la IA no puede inventarlas`);
  if (palabras(texto) > MAX_PALABRAS) throw new Error(`el texto pasa de ${MAX_PALABRAS} palabras`);
  // Un cierre viejo con GUÍA (de la IA o de una plantilla) se quita: el cierre de ahora es CITAS.
  const sinGuia = texto.replace(/[^.!?]*\bGU[ÍI]A\b[^.!?]*[.!?]?/g, '').replace(/\s+/g, ' ').trim();
  return { titular, texto: /\bCITAS\b/.test(sinGuia) ? sinGuia : `${sinGuia} ${CTA}`.trim() };
}

/** Etiqueta del embudo para el guion: { embudo: 'TOFU' | 'MOFU' | 'BOFU' } o nada si no hay etapa. */
function etiqueta(etapa) {
  return lecciones.EMBUDO[etapa] ? { embudo: lecciones.EMBUDO[etapa].sigla } : {};
}

/**
 * Guion con plantilla. Con la etapa "atraer" del embudo siempre sale el tutorial (con su propio titular); con otra
 * etapa, la plantilla del tema del viral o, si no hay, la de la etapa.
 */
async function guionSimulado(viral, gancho = null, etapa = null) {
  if (etapa === 'atraer') return { ...validarGuion(PLANTILLA_TUTORIAL), fuente: 'plantilla', tema: lecciones.TEMA_TUTORIAL, gancho: null, etapa, ...etiqueta(etapa) };
  const temaViral = viral && viral.explicacion && viral.explicacion.tema;
  const tema = etapa ? lecciones.temaParaEtapa(etapa, temaViral) : temaViral;
  const p = conGancho(PLANTILLAS[tema] || PLANTILLA_BASE, gancho);
  return { ...validarGuion(p), fuente: 'plantilla', tema: PLANTILLAS[tema] ? tema : null, gancho: gancho && lecciones.tipoPermitido(gancho.tipo) ? gancho.tipo : null, etapa, ...etiqueta(etapa) };
}

/** Instrucción del gancho para la IA: el tipo que gana y ejemplos que NO debe copiar. */
function promptGancho(gancho) {
  if (!gancho || !lecciones.tipoPermitido(gancho.tipo)) return '';
  const ejemplos = (gancho.ejemplos || []).map((e) => e.texto).filter(Boolean).slice(0, 3);
  return `El titular es el gancho de los primeros 3 segundos: usa este tipo de gancho, que está rindiendo más de lo normal en tu nicho y en cuentas grandes: ${gancho.descripcion}. `
    + (ejemplos.length ? `Ejemplos reales solo para que veas la estructura (no copies sus palabras): ${JSON.stringify(ejemplos)}. ` : '');
}

function geminiGuionista({ apiKey = process.env.GEMINI_API_KEY, Gemini, personalidad = cargarPersonalidad(), marca = agenteBranding() } = {}) {
  return async function escribir(viral, gancho = null, etapa = null) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const e = (viral && viral.explicacion) || {};
    const prompt = `${personalidad.texto} ${marca.prompt()} `
      + 'Escribe el guion de un video vertical corto para vender el agente de WhatsApp que contesta y agenda citas '
      + 'a negocios pequeños de Colombia (pilates, uñas, barberías). Lo dices tú, en primera persona y con tu forma de ser. '
      + 'Toma la idea de este video que pegó, sin copiar sus palabras. Responde SOLO JSON con titular (máximo 8 palabras, pregunta o frase '
      + `que enganche) y texto (máximo 40 palabras, español de Colombia). No pongas otras cifras ni prometas resultados. `
      + `${pruebaSocial.datoParaPrompt()} `
      + (etapa === 'atraer' ? '' : promptGancho(gancho))
      + (lecciones.EMBUDO[etapa] ? `${lecciones.EMBUDO[etapa].prompt} ` : '')
      + lecciones.promptLecciones()
      + `Idea: ${JSON.stringify({ gancho: e.gancho, tema: e.tema, formato: e.formato, comoAdaptarlo: e.comoAdaptarlo })}`;
    const result = await model.generateContent(prompt);
    const guion = validarGuion(JSON.parse(result.response.text()));
    // El agente de branding revisa que suene al personaje; si no, se usa la plantilla (que sí cumple).
    const revision = marca.revisar(guion);
    if (!revision.ok) throw new Error(`no sigue la ficha del personaje: ${revision.problemas.join(', ')}`);
    const tema = etapa ? lecciones.temaParaEtapa(etapa, e.tema) : (e.tema || null);
    return { ...guion, fuente: 'gemini', tema, gancho: etapa !== 'atraer' && gancho && lecciones.tipoPermitido(gancho.tipo) ? gancho.tipo : null, etapa, ...etiqueta(etapa) };
  };
}

function defaultGuionista(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiGuionista({ apiKey: env.GEMINI_API_KEY });
  return guionSimulado;
}

/** Escribe el guion; si la IA falla o se sale de las reglas, usa la plantilla y lo dice. */
async function escribirGuion(viral, { guionista = defaultGuionista(), gancho = null, etapa = null } = {}) {
  try {
    return await guionista(viral, gancho, etapa);
  } catch (error) {
    return { ...(await guionSimulado(viral, gancho, etapa)), aviso: `La IA no sirvió para el guion (${error.message}); usé la plantilla.` };
  }
}

module.exports = { escribirGuion, guionSimulado, conGancho, promptGancho, TITULAR_POR_TIPO, geminiGuionista, defaultGuionista, validarGuion, PLANTILLAS, PLANTILLA_TUTORIAL, CTA };
