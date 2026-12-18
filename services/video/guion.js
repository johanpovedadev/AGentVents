const { geminiModel } = require('../aiModel');

/**
 * Guionista del video del día: convierte un video viral (y su explicación) en el titular y el texto que dice el
 * león o tu avatar.
 *
 * En fácil: el buscador dice "este video pegó porque habla de clientes que faltan, en formato POV". El guionista
 * escribe un video NUEVO sobre ese mismo tema para tu agente de citas, corto (unos 15 a 20 segundos leído) y con
 * el cierre "escribe GUÍA". No copia el video de otro: toma la idea, no las palabras.
 *
 * Técnico: `guionSimulado` son plantillas por tema (pruebas y modo sin IA). `geminiGuionista` pide JSON a Gemini
 * solo con ALLOW_REAL_AI=1. Regla del ecosistema: la IA no inventa cifras, así que un guion con números se rechaza
 * y se usa la plantilla, con aviso.
 */

const CTA = 'Escribe GUÍA y te muestro cómo funciona.';
const MAX_PALABRAS = 50;

const PLANTILLAS = {
  'agenda y citas': {
    titular: '¿Tu agenda depende de que contestes a tiempo?',
    texto: 'Cada cita que llega por WhatsApp mientras atiendes es una cita en riesgo. Mi agente responde, ofrece los horarios libres y deja la cita agendada, aunque tú estés ocupado.'
  },
  'contestar WhatsApp': {
    titular: '¿Cuántas citas pierdes por contestar tarde?',
    texto: 'Si contestas el WhatsApp a las nueve de la noche, ese cliente ya agendó con otro. Mi agente responde al instante, de día y de noche, y agenda por ti.'
  },
  'clientes que faltan': {
    titular: 'El cliente que no llega también cuesta',
    texto: 'Un cupo vacío es plata que no vuelve. Mi agente le recuerda la cita a tu cliente un día antes y si no puede venir, le ofrece otro horario.'
  },
  'trabajar solo': {
    titular: '¿Atiendes, cobras y contestas tú solo?',
    texto: 'No necesitas una recepcionista para no perder clientes. Mi agente contesta el WhatsApp y agenda mientras tú te enfocas en atender.'
  },
  'día a día del negocio': {
    titular: 'Así se ve un día sin perseguir mensajes',
    texto: 'Abres el negocio y las citas del día ya están confirmadas. Eso hace mi agente de WhatsApp: contesta, agenda y recuerda, para que tú solo atiendas.'
  }
};
const PLANTILLA_BASE = {
  titular: '¿Tu negocio vive pegado al WhatsApp?',
  texto: 'Mi agente de WhatsApp contesta a tus clientes, les muestra los horarios libres y deja la cita agendada, de día y de noche.'
};

function palabras(texto) {
  return String(texto || '').trim().split(/\s+/).filter(Boolean).length;
}

/** El guion final siempre cierra con la llamada a la acción y sin cifras. */
function validarGuion(g) {
  const titular = String(g && g.titular || '').trim();
  const texto = String(g && g.texto || '').trim();
  if (!titular || !texto) throw new Error('el guion vino sin titular o sin texto');
  if (/\d/.test(titular + texto)) throw new Error('el guion trae cifras y la IA no puede inventarlas');
  if (palabras(texto) > MAX_PALABRAS) throw new Error(`el texto pasa de ${MAX_PALABRAS} palabras`);
  return { titular, texto: texto.includes('GUÍA') ? texto : `${texto} ${CTA}` };
}

async function guionSimulado(viral) {
  const tema = viral && viral.explicacion && viral.explicacion.tema;
  const p = PLANTILLAS[tema] || PLANTILLA_BASE;
  return { ...validarGuion(p), fuente: 'plantilla', tema: PLANTILLAS[tema] ? tema : null };
}

function geminiGuionista({ apiKey = process.env.GEMINI_API_KEY, Gemini } = {}) {
  return async function escribir(viral) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const e = (viral && viral.explicacion) || {};
    const prompt = 'Escribe el guion de un video vertical corto para vender un agente de WhatsApp que contesta y agenda citas '
      + 'a negocios pequeños de Colombia (pilates, uñas, barberías). Lo dice un personaje amable en primera persona ("mi agente"). '
      + 'Toma la idea de este video que pegó, sin copiar sus palabras. Responde SOLO JSON con titular (máximo 8 palabras, pregunta o frase '
      + `que enganche) y texto (máximo 40 palabras, español de Colombia). No pongas cifras ni prometas resultados. `
      + `Idea: ${JSON.stringify({ gancho: e.gancho, tema: e.tema, formato: e.formato, comoAdaptarlo: e.comoAdaptarlo })}`;
    const result = await model.generateContent(prompt);
    return { ...validarGuion(JSON.parse(result.response.text())), fuente: 'gemini', tema: e.tema || null };
  };
}

function defaultGuionista(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiGuionista({ apiKey: env.GEMINI_API_KEY });
  return guionSimulado;
}

/** Escribe el guion; si la IA falla o se sale de las reglas, usa la plantilla y lo dice. */
async function escribirGuion(viral, { guionista = defaultGuionista() } = {}) {
  try {
    return await guionista(viral);
  } catch (error) {
    return { ...(await guionSimulado(viral)), aviso: `La IA no sirvió para el guion (${error.message}); usé la plantilla.` };
  }
}

module.exports = { escribirGuion, guionSimulado, geminiGuionista, defaultGuionista, validarGuion, PLANTILLAS, CTA };
