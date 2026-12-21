/**
 * ¿El negocio de verdad nos respondió, o solo fue su mensaje automático? (Johan, 21 dic 2026: "está reenviando
 * mensajes a los que respondieron con el auto mensaje").
 *
 * En fácil: muchos negocios tienen en WhatsApp Business un saludo que sale solo ("Gracias por comunicarte con X,
 * ¿cómo podemos ayudarte?"). Antes, cualquier mensaje que llegaba contaba como "respondió", así que a esos negocios
 * les salía un seguimiento como si hubieran mostrado interés. Ahora la IA lee la conversación como la leería Johan y
 * dice si detrás hubo una persona que de verdad contestó lo que le escribimos. Si la IA no está o falla, no se da por
 * hecho que respondió: mejor no escribir que escribirle de más a alguien (falla cerrado).
 *
 * Regla de Johan: no parches. Aquí no hay lista de frases prohibidas: la IA entiende la conversación (quién escribió
 * qué, cuánto tardó y si lo que llegó contesta lo que le dijimos o es un saludo genérico).
 *
 * Técnico: clasificador de intención con un LLM (LLM-as-a-judge) que devuelve JSON, con el juez inyectado para
 * probarlo con IA simulada. Para recordarlo: "un contestador no es una persona".
 */

const { geminiModel } = require('./aiModel');

const MAX_MENSAJES = 12;

function cuando(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 'sin hora' : new Date(t).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

/** La conversación en texto para la IA: quién, cuándo y qué dijo (lo último primero no: en orden). */
function conversacionParaIa(mensajes) {
  return mensajes
    .filter((m) => m && (m.direction === 'INBOUND' || m.direction === 'OUTBOUND') && String(m.body || '').trim())
    .sort((a, b) => (Date.parse(a.sentAt) || 0) - (Date.parse(b.sentAt) || 0))
    .slice(-MAX_MENSAJES)
    .map((m) => `[${cuando(m.sentAt)}] ${m.direction === 'OUTBOUND' ? 'JOHAN' : 'NEGOCIO'}: ${String(m.body).slice(0, 600)}`)
    .join('\n');
}

function promptJuez(conversacion) {
  return [
    'Eres el asistente de ventas de Johan. Lee esta conversación de WhatsApp entre Johan y un negocio al que él le escribió.',
    'Decide si el NEGOCIO respondió de verdad (una persona leyó lo que Johan escribió y le contestó: una pregunta, un "sí", un "no gracias", un "¿cuánto cuesta?", una queja, cualquier cosa que conteste a Johan) o si lo único que llegó fueron mensajes automáticos de WhatsApp Business (saludo de bienvenida, mensaje de ausencia, horario de atención, menú de opciones, "gracias por comunicarte", respuestas que no tienen que ver con lo que Johan dijo).',
    'Fíjate en el sentido, no en palabras sueltas: un automático suele llegar segundos o minutos después y sirve para cualquier cliente; una persona contesta a lo que Johan escribió.',
    'Si no está claro, elige "automatico": es peor escribirle de más a alguien que no escribirle.',
    'Responde SOLO un JSON, sin texto alrededor: {"respondio": "persona" o "automatico", "motivo": "una frase corta en español"}',
    '',
    conversacion
  ].join('\n');
}

function leerJson(texto) {
  const s = String(texto || '');
  const ini = s.indexOf('{');
  const fin = s.lastIndexOf('}');
  if (ini < 0 || fin <= ini) return null;
  try { return JSON.parse(s.slice(ini, fin + 1)); } catch (_) { return null; }
}

/**
 * @param {Array<{direction: string, body: string, sentAt: string}>} mensajes  historial del CRM
 * @param {{ juez?: (prompt: string) => Promise<string> }} [opts]
 * @returns {Promise<{ real: boolean|null, motivo: string, porIa: boolean }>}
 *   real = true (respondió una persona), false (no respondió o solo un automático), null (no se pudo saber).
 */
async function respondioDeVerdad(mensajes, { juez } = {}) {
  const lista = Array.isArray(mensajes) ? mensajes : [];
  if (!lista.some((m) => m && m.direction === 'INBOUND' && String(m.body || '').trim())) {
    return { real: false, motivo: 'no ha escrito nada', porIa: false };
  }
  if (typeof juez !== 'function') return { real: null, motivo: 'sin IA para confirmar si respondió una persona', porIa: false };
  let r = null;
  try {
    r = leerJson(await juez(promptJuez(conversacionParaIa(lista))));
  } catch (_) {
    r = null;
  }
  const tipo = r && String(r.respondio || '').toLowerCase();
  if (tipo !== 'persona' && tipo !== 'automatico') {
    return { real: null, motivo: 'la IA no dio una respuesta clara', porIa: false };
  }
  const motivo = String(r.motivo || '').trim().slice(0, 160) || (tipo === 'persona' ? 'respondió una persona' : 'solo llegó un mensaje automático');
  return { real: tipo === 'persona', motivo, porIa: true };
}

/** Juez con Gemini (mismo modelo del plan). Sin GEMINI_API_KEY: sin juez, y respondioDeVerdad falla cerrado. */
function juezGemini(env = process.env) {
  if (!env.GEMINI_API_KEY) return undefined;
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const model = new GoogleGenerativeAI(env.GEMINI_API_KEY).getGenerativeModel({
    model: geminiModel(env),
    generationConfig: { temperature: 0, responseMimeType: 'application/json' }
  });
  return async (prompt) => (await model.generateContent(prompt)).response.text();
}

module.exports = { respondioDeVerdad, juezGemini, conversacionParaIa, promptJuez, leerJson };
