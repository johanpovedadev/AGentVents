/**
 * Plan de seguimiento de la mañana (Johan, 15 nov 2026: "la idea es que en la mañana me
 * ayude con plan de seguimiento de los contactos").
 *
 * Toma los prospectos de Lion Platform con seguimiento para hoy o vencido, los ordena
 * (calientes primero, luego los que más llevan esperando) y para cada uno arma un
 * mensaje corto de WhatsApp listo para mandar, con su enlace wa.me. El mensaje lo
 * escribe Gemini a partir del próximo paso y el resumen; si no hay IA o falla, se
 * usa una plantilla. Johan revisa y manda él: aquí no se envía nada a nadie.
 *
 * Desde el 27 nov 2026 (Johan: "dimos precios y no cerramos"):
 *  - Además de los seguimientos, el plan trae NEGOCIOS NUEVOS para el primer mensaje (10 por defecto), con su
 *    enlace wa.me: Johan los toca en el celular y envía desde su WhatsApp. Así la venta no depende de su PC.
 *  - Técnica "preguntar antes del precio" para todo lo nuevo: el primer mensaje termina con una pregunta sobre
 *    SU problema; si responde, las 3 preguntas (qué quiere resolver, para cuándo, cuánto pensaba invertir, esta de
 *    última y con rangos) y el cierre es una llamada de 15 minutos. Los prospectos que ya venían en conversación
 *    antes de esa fecha siguen con el seguimiento de siempre.
 *  - Los negocios ya sugeridos se guardan en data/ventas_sugeridos.json (en el servidor) para no repetirlos.
 */

const fs = require('fs');
const { geminiModel } = require('./aiModel');
const { traeOferta } = require('./salesSender');
const { respondioDeVerdad } = require('./respuestaReal');
const path = require('path');

const CLOSED_STAGES = new Set(['PERDIDO', 'CLIENTE_ACTIVO', 'CERRADO_GANADO', 'CERRADO_PERDIDO']);
const TEMP_ORDER = { HOT: 0, WARM: 1, COLD: 2 };
const TEMP_ICON = { HOT: '🔥', WARM: '🟡', COLD: '🔵' };
const DEFAULT_LIMIT = 8;
// 20 dic 2026 (Johan): "que sean menos, por ahí 5 diarios y seguimientos". Antes eran 10.
const DEFAULT_NEW_LIMIT = Number(process.env.VENTAS_NUEVOS_DIA) > 0 ? Number(process.env.VENTAS_NUEVOS_DIA) : 5;
const TECHNIQUE_SINCE = '2026-11-27';
const RESUGGEST_DAYS = 21;
// Regla de Johan (27 nov 2026, "la idea sería siempre llegar a acuerdos, déjalo en reglas"): cada mensaje busca cerrar
// un ACUERDO concreto del siguiente paso (qué hacemos y cuándo), no dejar la conversación abierta.
// Reenganchar (29 nov 2026): cada seguimiento lleva algo de VALOR, no solo "¿cómo vas?". Ideas de lo que se puede ofrecer.
// 21 dic 2026: sin la prueba sin costo (Johan aún no decide ofertas).
const REENGAGE_RULE = 'REENGANCHE: no escribas solo "¿cómo vas con lo que hablamos?". Da algo de valor y varía: ofrecer un video corto de cómo respondería el asistente con SU menú o sus productos; una pregunta sobre su negocio (temporada, hora pico, quién contesta). Si ya van 2 recordatorios sin respuesta, escribe un mensaje de cierre amable ("¿lo dejamos para más adelante? te escribo en enero") sin insistir.';

const AGREEMENT_RULE = 'REGLA: busca siempre llegar a un ACUERDO concreto del siguiente paso (qué hacemos y cuándo): por ejemplo, ofrece dos opciones de día y hora, o "¿te parece si el jueves te mando el demo con tus productos?". Nunca dejes la conversación en "cualquier cosa me avisas".';
// PROMO DE FUNDADORES (Johan, 1 dic 2026): SOLO este mes y para MÁXIMO 5 negocios. Se retoma a los que ya mostraron
// interés (temperatura caliente/tibia o en demo/propuesta/negociación) y se les ofrece la promo, una sola vez cada uno.
// 21 dic 2026 (Johan): "por ahora el precio no lo vamos a mostrar" y el mes gratis sería solo para los que estaban
// interesados y cumplan requisitos que todavía no define. Por eso la promo queda APAGADA hasta VENTAS_PROMO=1, y cuando
// se prenda no lleva precio. Los mensajes a negocios nuevos y los seguimientos ya no mencionan ninguna oferta.
const PROMO = {
  desde: '2026-12-01',
  hasta: '2026-12-31',
  cupos: 5,
  porDia: 5,
  oferta: 'PROMO FUNDADORES, SOLO PARA QUIEN YA MOSTRÓ INTERÉS Y CUMPLE LOS REQUISITOS: un nuevo empleado 24/7 en su WhatsApp que atiende con su forma de hablar. Primer mes gratis con instalación y soporte. NO digas precios ni cuánto cuesta después.',
  requisitos: 'Requisitos para el cupo: reciben pedidos o preguntas por WhatsApp todos los días, entregan el menú con precios, el asistente queda conectado a su número en máximo 7 días (si no, el cupo pasa a otro negocio), una persona del negocio queda a cargo, y si les sirve dan un testimonio.'
};
const INTERESTED_STAGES = new Set(['DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION']);

function promoActive(today, promo = PROMO, env = process.env) {
  return env.VENTAS_PROMO === '1' && Boolean(today) && today >= promo.desde && today <= promo.hasta;
}

/**
 * Los que mostraron interés y todavía no recibieron la promo: calientes primero. Si los 5 cupos ya se llenaron
 * (prospectos que pasaron a CLIENTE_ACTIVO desde que empezó la promo, según el registro), no sale nadie.
 */
function selectPromo(prospects, { today, sent = {}, limit = PROMO.porDia, promo = PROMO, env = process.env } = {}) {
  if (!promoActive(today, promo, env)) return [];
  const list = Array.isArray(prospects) ? prospects : [];
  const tomados = list.filter((p) => p && p.stage === 'CLIENTE_ACTIVO' && sent[p.id]).length;
  if (tomados >= promo.cupos) return [];
  return list
    .filter((p) => p && !CLOSED_STAGES.has(p.stage) && digits(p.phone) && !sent[p.id]
      && (p.temperature === 'HOT' || p.temperature === 'WARM' || INTERESTED_STAGES.has(p.stage)))
    .sort((a, b) => (TEMP_ORDER[a.temperature] ?? 3) - (TEMP_ORDER[b.temperature] ?? 3))
    .slice(0, Math.min(limit, promo.cupos - tomados));
}

/** Mensaje de respaldo (sin IA) para retomar con la promo. */
function promoTemplate(p) {
  const name = firstName(p.businessName);
  return `${name ? `Hola ${name}` : 'Hola'}, te escribe Johan 🦁 Como ya habíamos hablado del asistente para tu WhatsApp, te cuento que abrí unos cupos de fundador con el primer mes gratis para los negocios que cumplan unos requisitos. ¿Te cuento cuáles son y lo conectamos esta semana?`;
}

async function writePromoMessages(items, writer) {
  const out = [];
  for (const p of items) {
    let text = '';
    if (writer) {
      try {
        const prompt = [
          'Escribe UN mensaje de WhatsApp (máximo 4 líneas, español de Colombia, cercano y con emoción, que suene a persona) para retomar a un negocio que YA mostró interés en el asistente de Johan y ofrecerle la promo.',
          PROMO.oferta,
          `Usa el branding emocional con SU momento: el dolor (${NICHE_PAIN[nicheRank(p)]}) o el deseo (${NICHE_DESIRE[nicheRank(p)]}). Di que es para negocios que cumplan unos requisitos. No prometas que nunca se equivoca. Sin precios ni cifras de dinero, sin enlaces, sin comillas.`,
          'Termina con una pregunta que lleve a un ACUERDO concreto: separar el cupo y conectar el asistente un día de esta semana (dale dos opciones).',
          `Negocio: ${p.businessName}`,
          `Lo que habíamos hablado: ${p.priorityReason || p.nextStep || 'mostró interés en el asistente'}`
        ].join('\n');
        text = String(await writer(prompt) || '').trim().replace(/^["“]|["”]$/g, '');
        if (/https?:\/\/|\$\s?\d/.test(text)) text = '';
      } catch (_) {
        text = '';
      }
    }
    out.push({ p, text: text || promoTemplate(p), fromAi: Boolean(text) });
  }
  return out;
}

function formatPromo(planned, today) {
  if (!planned.length) return '';
  const lines = [`🦁 Promo fundadores (solo diciembre, máx. ${PROMO.cupos} cupos) — ${planned.length} interesado(s) para retomar hoy:`];
  planned.forEach(({ p, text }, i) => {
    const icon = TEMP_ICON[p.temperature] || '⚪';
    lines.push('');
    lines.push(`P${i + 1}. ${icon} ${p.businessName}`);
    lines.push(`   💬 ${text}`);
    lines.push(`   📲 ${waLink(p, text)}`);
  });
  lines.push('');
  lines.push(`📋 ${PROMO.requisitos}`);
  return lines.join('\n');
}

// Fundadores (Johan, 12 dic 2026): los 5 primeros clientes salen de negocios de CITAS (estética, odontología, pilates…):
// Bri Pilates ya es el caso para la demo y un error pesa menos que un pedido mal armado. Las heladerías vuelven a ir
// primero cuando Mundo Helados dé su testimonio (VENTAS_NICHO=comida).
const CITAS = /est[eé]tic|spa\b|u[nñ]as|manicur|pedicur|ceja|pesta[nñ]|depila|l[aá]ser|odont|dental|dentist|ortodon|pilates|yoga|gimnas|gym|crossfit|fisioter|quiropr|masaj|peluquer|sal[oó]n de belleza|barber|[oó]ptic|optometr|psicol|nutrici|dermat|tatu|veterin/i;
const HELADERIA = /helad|gelat|ice ?cream|paleter|yogur|malteada|crepe|postre|fresas con crema/i;
// Diciembre y enero (Johan, 1 dic 2026): después de las heladerías, lo que más se pide a domicilio en temporada.
const COMIDA_RAPIDA = /comida r[aá]pida|hambur|burger|salchipap|pizz|perro|asad|pollo|broaster|lech[oó]n|chicharr|parrill|alitas|wings/i;
const PANADERIA = /panad|pastel|reposter|tortas?\b|bu[nñ]uel|natilla|bizcoch|cake/i;

// Branding emocional por nicho (1 dic 2026): el momento exacto en que a ESE negocio le duele el WhatsApp, y lo que gana.
const NICHE_PAIN = [
  'cuando una clienta escribe a las 9 de la noche preguntando si hay cita para mañana y, cuando le contestan al otro día, ya agendó en otro lado',
  'el sábado o el domingo a media tarde, con calor, la heladería llena y el WhatsApp sonando sin que nadie alcance a contestar',
  'el viernes en la noche (y el 24 y el 31), con la plancha llena y los pedidos acumulándose en el WhatsApp',
  'los encargos de diciembre (buñuelos, natilla, tortas) que llegan por WhatsApp mientras atienden el mostrador',
  'la hora del almuerzo, cuando no dan abasto y los mensajes se quedan sin responder',
  'cuando están atendiendo a alguien en persona y el WhatsApp sigue sonando'
];
const NICHE_DESIRE = [
  'que mientras atienden a una clienta, alguien ya esté respondiendo precios y dejando las próximas citas agendadas y confirmadas',
  'que mientras sirven los helados, alguien ya esté tomando los próximos pedidos con sabores, toppings y dirección',
  'que mientras sale la comida de la plancha, alguien ya tenga anotados los siguientes pedidos completos',
  'que los encargos queden anotados solos, con fecha, hora y lo que el cliente quiere',
  'que los pedidos del almuerzo lleguen ya completos, sin perder a nadie',
  'que ningún cliente se quede esperando respuesta, ni de noche'
];
// Versión corta para la plantilla del primer mensaje (21 dic 2026: que quepa en 3 líneas). Mismo orden que NICHE_PAIN.
const NICHE_PAIN_CORTO = [
  'una clienta que pide cita a las 9 de la noche se va con otro lado si nadie le contesta',
  'un domingo de calor el WhatsApp suena y nadie alcanza a contestar los pedidos',
  'el viernes en la noche los pedidos se acumulan en el WhatsApp mientras la plancha está llena',
  'en diciembre los encargos llegan por WhatsApp mientras atienden el mostrador',
  'a la hora del almuerzo los mensajes se quedan sin responder',
  'mientras atienden a alguien en persona, el WhatsApp sigue sonando sin respuesta'
];
const NICHE_DESIRE_CORTO = [
  'mientras atienden a una clienta, las próximas citas pueden quedar agendadas y confirmadas solas',
  'mientras sirven los helados, los próximos pedidos pueden quedar tomados con sabores y dirección',
  'mientras sale la comida, los siguientes pedidos pueden quedar anotados completos',
  'los encargos pueden quedar anotados solos, con fecha y hora',
  'los pedidos del almuerzo pueden llegar completos, sin perder a nadie',
  'ningún cliente tiene por qué quedarse esperando respuesta, ni de noche'
];
const AB_VARIANTS = ['dolor', 'deseo'];

/** Prueba A/B del primer mensaje: la mitad recibe el ángulo del dolor y la otra mitad el del deseo (fijo por negocio). */
function abVariant(p) {
  const n = Number(p && p.id);
  const k = Number.isFinite(n) ? n : String((p && p.id) || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AB_VARIANTS[Math.abs(k) % 2];
}

/** Datos REALES del negocio que se pueden mencionar (nunca inventados). */
function businessFacts(p) {
  const facts = [];
  if (p && Number(p.googleRating)) facts.push(`tiene ${p.googleRating} estrellas en Google`);
  if (p && /domicilio: s[ií]/i.test(String(p.priorityReason || ''))) facts.push('hace domicilios (según Google Maps)');
  return facts;
}

const AB_TAG = (v) => `ab-${v}`;
const AB_ANSWERED_STAGES = new Set(['DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION', 'CLIENTE_ACTIVO', 'CERRADO_GANADO']);

/** Cuántos respondieron a cada versión (por la etiqueta que quedó en el CRM). */
function abReport(prospects) {
  const out = {};
  for (const v of AB_VARIANTS) {
    const group = (Array.isArray(prospects) ? prospects : []).filter((p) => p && Array.isArray(p.tags) && p.tags.includes(AB_TAG(v)));
    const answered = group.filter((p) => AB_ANSWERED_STAGES.has(p.stage) || p.temperature === 'HOT' || p.temperature === 'WARM').length;
    out[v] = { sent: group.length, answered };
  }
  return out;
}

function formatAb(rep) {
  const { dolor, deseo } = rep;
  if (!dolor.sent && !deseo.sent) return '';
  const pct = (x) => (x.sent ? Math.round((x.answered / x.sent) * 100) : 0);
  let verdict = 'aún pocos datos (se decide con 10 enviados de cada una)';
  if (dolor.sent >= 10 && deseo.sent >= 10) {
    verdict = pct(dolor) === pct(deseo) ? 'van empatadas' : `va ganando ${pct(dolor) > pct(deseo) ? '😣 Dolor' : '✨ Deseo'}`;
  }
  return `🧪 Prueba A/B del primer mensaje: 😣 Dolor ${dolor.answered}/${dolor.sent} respondieron (${pct(dolor)} %) · ✨ Deseo ${deseo.answered}/${deseo.sent} (${pct(deseo)} %) — ${verdict}.`;
}

/** Índice del nicho (también elige el dolor y el deseo del mensaje): 0 citas, 1 heladerías, 2 comida rápida, 3 panaderías, 4 otra comida, 5 el resto. */
function nicheRank(p) {
  const t = `${p.businessType || ''} ${p.businessName || ''}`;
  if (CITAS.test(t)) return 0;
  if (HELADERIA.test(t)) return 1;
  if (COMIDA_RAPIDA.test(t)) return 2;
  if (PANADERIA.test(t)) return 3;
  if (FOOD.test(t)) return 4;
  return 5;
}

/**
 * Orden para escoger los negocios nuevos. VENTAS_NICHO=citas (por defecto desde el 12 dic 2026): citas primero, luego
 * comida y el resto. VENTAS_NICHO=comida: el orden de diciembre (heladerías → comida rápida → panaderías → otra comida),
 * con citas después de la comida.
 */
function selectionRank(p, nicho = process.env.VENTAS_NICHO || 'citas') {
  const r = nicheRank(p);
  if (nicho === 'comida') return r === 0 ? 4.5 : r;
  return r;
}

/** Qué hace el asistente, dicho en las palabras de ese tipo de negocio. */
function nicheOffer(p) {
  return nicheRank(p) === 0
    ? 'responde precios y horarios, agenda las citas y las confirma el día antes'
    : 'contesta el WhatsApp del negocio con el menú, los precios y los domicilios';
}
const FOOD = /helad|restaur|comida|pana|caf[eé]|pastel|pizz|hambur|asad|postre|fruter|jugo|almuerz|piquete|reposter|sushi|pollo|pescad|mariscos|arepa|empanad|crepe|perro|burger|wok|parrill/i;

function digits(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) return `57${d}`;
  return d.length >= 11 ? d : '';
}

function firstName(name) {
  const clean = String(name || '').replace(/\(.*?\)/g, '').trim();
  return clean.split(/\s+/)[0] || '';
}

/**
 * Prospectos que toca contactar hoy, en orden.
 * @param {Array<object>} prospects  respuesta de /prospects
 * @param {string} today  YYYY-MM-DD (Bogotá)
 */
function selectDue(prospects, today, limit = DEFAULT_LIMIT) {
  return (Array.isArray(prospects) ? prospects : [])
    .filter((p) => p && p.nextActionDate && p.nextActionDate <= today && !CLOSED_STAGES.has(p.stage) && digits(p.phone))
    .sort((a, b) => (TEMP_ORDER[a.temperature] ?? 3) - (TEMP_ORDER[b.temperature] ?? 3) || a.nextActionDate.localeCompare(b.nextActionDate))
    .slice(0, limit);
}

/** ¿Este prospecto va con la técnica de preguntas? (contactado por primera vez desde el 27 nov 2026) */
function usesQuestions(p) {
  const first = p && (p.firstContactAt || p.lastOutreachSentAt || p.createdAt);
  return Boolean(first) && String(first).slice(0, 10) >= TECHNIQUE_SINCE;
}

/** Celular colombiano válido para WhatsApp (57 + 3xxxxxxxxx). */
function mobile(phone) {
  const d = digits(phone);
  return /^573\d{9}$/.test(d) ? d : '';
}

/** Una sola sede por cadena: "Storia D'Amore Calle 93" y "Storia D'Amore zona T" cuentan como la misma. */
function chainKey(name) {
  return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['restaurante', 'the', 'los', 'las', 'del'].includes(w))
    .slice(0, 2).join(' ');
}

/**
 * Negocios para el primer mensaje: por contactar, nunca contactados, con celular, sin sugerir en los últimos
 * RESUGGEST_DAYS días. Primero comida y pedidos (los que más sufren el WhatsApp), luego mejor calificación.
 * @param {Array<object>} prospects
 * @param {{ limit?: number, suggested?: Object<string,string>, today: string }} opts
 */
function selectNew(prospects, opts) {
  const { limit = DEFAULT_NEW_LIMIT, suggested = {}, today } = opts;
  const cutoff = new Date(new Date(`${today}T12:00:00Z`).getTime() - RESUGGEST_DAYS * 86400000).toISOString().slice(0, 10);
  const pool = (Array.isArray(prospects) ? prospects : [])
    .filter((p) => p && p.stage === 'POR_CONTACTAR' && !p.lastOutreachSentAt && !p.nextActionDate && mobile(p.phone))
    .filter((p) => !(suggested[p.id] && suggested[p.id] >= cutoff))
    // Negocios de citas primero (fundadores, 12 dic 2026); VENTAS_NICHO=comida vuelve al orden de heladerías.
    .map((p) => ({ p, food: selectionRank(p), rating: Number(p.googleRating) || 0 }))
    .sort((a, b) => a.food - b.food || b.rating - a.rating || Number(a.p.id) - Number(b.p.id));
  const seen = new Set();
  const out = [];
  for (const { p } of pool) {
    const key = chainKey(p.businessName);
    if (key && seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

// Primer mensaje corto (21 dic 2026): un párrafo, máximo ~55 palabras.
const MAX_PALABRAS_PRIMERO = 55;
function cabeEnTresLineas(text) {
  const t = String(text || '').trim();
  return !/\n\s*\n/.test(t) && t.split(/\s+/).filter(Boolean).length <= MAX_PALABRAS_PRIMERO + 10;
}

// Preguntas para negocios de citas (21 dic 2026): a un salón no se le pregunta por el domiciliario.
const QUESTIONS_CITAS = [
  '¿Quién les contesta cuando el salón está lleno?',
  '¿Se les quedan citas sin responder en la noche?',
  '¿Cuántas personas les piden cita por WhatsApp en un día bueno?',
  '¿Les pasa que preguntan precios y después no vuelven a escribir?',
  '¿Quién les confirma las citas del día siguiente?',
  '¿Qué es lo que más les preguntan por WhatsApp?'
];
const QUESTIONS = [
  '¿Hoy quién les contesta el WhatsApp cuando están llenos?',
  '¿Se les quedan mensajes sin responder en la hora pico?',
  '¿Cuántos mensajes de WhatsApp les llegan en un día bueno?',
  '¿Les pasa que preguntan precios y después no vuelven a escribir?',
  '¿Quién les responde los pedidos cuando el domiciliario está en la calle?',
  '¿Qué es lo que más les preguntan por WhatsApp?'
];

/** Qué hace el asistente, en pocas palabras (para la plantilla corta). */
function nicheOfferCorto(p) {
  return nicheRank(p) === 0 ? 'agenda y confirma citas por WhatsApp' : 'toma los pedidos por WhatsApp con su menú';
}

/**
 * Primer mensaje de respaldo (sin IA): un párrafo de 3 líneas, sin precio ni oferta, con saludo natural, el problema
 * afirmado (o el deseo, según la prueba A/B) y una pregunta sobre SU problema (21 dic 2026).
 */
function firstTemplate(p, i = 0) {
  const n = Number(p.id) || i;
  const preguntas = nicheRank(p) === 0 ? QUESTIONS_CITAS : QUESTIONS;
  const question = preguntas[(n + i) % preguntas.length];
  const name = String(p.businessName || '').replace(/\(.*?\)/g, '').trim();
  const angle = abVariant(p) === 'dolor' ? `Pasa mucho que ${NICHE_PAIN_CORTO[nicheRank(p)]}.` : `Imagínense que ${NICHE_DESIRE_CORTO[nicheRank(p)]}.`;
  return `Hola${name ? `, equipo de ${name}` : ''} 👋 Soy Johan. ${angle} Tengo un asistente con IA que ${nicheOfferCorto(p)} a cualquier hora. ${question}`;
}

/**
 * Primeros mensajes con la técnica de preguntas: IA si hay (simulada en pruebas), plantilla si no.
 * @returns {Promise<Array<{ p: object, text: string, fromAi: boolean }>>}
 */
/**
 * Guía del aprendizaje (21 dic 2026): los mensajes que SÍ recibieron respuesta de una persona y los que no, sacados
 * de las conversaciones reales por services/ventasAprendizaje.js. La IA se guía por su forma, no los copia.
 */
function guiaAprendizaje(aprendizaje) {
  if (!aprendizaje) return '';
  const si = (aprendizaje.ejemplos || []).slice(0, 3).map((e, i) => `${i + 1}. ${String(e.mensaje).replace(/\s+/g, ' ').slice(0, 400)}`);
  const no = (aprendizaje.noFuncionaron || []).slice(0, 3).map((e, i) => `${i + 1}. ${String(e.mensaje).replace(/\s+/g, ' ').slice(0, 300)}`);
  const partes = [];
  if (si.length) partes.push(`MENSAJES DE JOHAN QUE SÍ RECIBIERON RESPUESTA DE UNA PERSONA (guíate por su tono, su largo y su forma de preguntar; no los copies y no tomes de ellos precios, ofertas ni enlaces):\n${si.join('\n')}`);
  if (no.length) partes.push(`MENSAJES QUE NO RECIBIERON RESPUESTA (no te parezcas a estos):\n${no.join('\n')}`);
  if (aprendizaje.resumen) partes.push(`LO QUE SE HA VISTO: ${String(aprendizaje.resumen).slice(0, 500)}`);
  return partes.join('\n');
}

async function writeFirstMessages(items, writer, aprendizaje = null) {
  const guia = guiaAprendizaje(aprendizaje);
  const out = [];
  for (const [i, p] of items.entries()) {
    let text = '';
    if (writer) {
      try {
        const prompt = [
          'Escribe el PRIMER mensaje de WhatsApp (español de Colombia, cercano, que suene a persona y no a plantilla) para un negocio que no conoce a Johan.',
          // 21 dic 2026 (revisión del mensaje a Matisse): a un negocio lleno se le lee mejor corto y directo.
          `FORMA: UN solo párrafo de máximo 3 líneas (unas ${MAX_PALABRAS_PRIMERO} palabras). Saluda natural, como "Hola, equipo de <nombre corto del negocio> 👋", y preséntate como Johan. Afirma el problema como algo que pasa (nada de "me pregunto", "me imagino" ni "qué tal el equipo de").`,
          `Idea: soy Johan, ayudo a negocios como el suyo a que nadie se quede sin respuesta en WhatsApp con un asistente con IA que ${nicheOffer(p)}, a cualquier hora.`,
          'REGLAS: sin precios y sin ofertas (nada de gratis, cupos, fundadores, descuentos, promociones ni pruebas sin costo: eso se habla solo cuando el negocio muestre interés), sin enlaces, sin comillas, sin "les ha pasado que". Termina con UNA pregunta sobre SU problema con el WhatsApp (por ejemplo quién les contesta cuando están llenos), nunca con "¿les muestro?".',
          `Negocio: ${p.businessName}`,
          `Tipo: ${p.businessType || 'sin dato'}`,
          `Zona: ${p.zone || p.city || 'Bogotá'}`,
          `Calificación en Google: ${p.googleRating || 'sin dato'}`,
          abVariant(p) === 'dolor'
            ? `ÁNGULO (prueba A/B): el DOLOR. Pinta en una frase este momento: ${NICHE_PAIN[nicheRank(p)]}.`
            : `ÁNGULO (prueba A/B): el DESEO. Pinta en una frase esto: ${NICHE_DESIRE[nicheRank(p)]}.`,
          businessFacts(p).length
            ? `Datos reales que PUEDES mencionar para que se note que lo escribiste para ellos (solo estos, no inventes otros): ${businessFacts(p).join('; ')}.`
            : 'No menciones datos del negocio que no estén aquí.',
          HELADERIA.test(`${p.businessType || ''} ${p.businessName || ''}`)
            ? 'Es una heladería o postres: puedes decir que el asistente está hecho para heladerías (toma sabores, toppings y domicilio). No digas que ya trabajas con otras heladerías.'
            : nicheRank(p) === 0
              ? 'Es un negocio de citas: habla de citas, agenda y confirmaciones (no de menú ni domicilios). No digas que ya trabajas con otros negocios como el suyo.'
              : '',
          guia
        ].filter(Boolean).join('\n');
        text = String(await writer(prompt) || '').trim().replace(/^["“]|["”]$/g, '');
        // Nunca enlaces, precios ni ofertas en el primer mensaje, ni un texto que no quepa en 3 líneas: si la IA se sale
        // de la regla, va la plantilla.
        if (/https?:\/\/|\$\s?\d/.test(text) || traeOferta(text) || !cabeEnTresLineas(text)) text = '';
      } catch (_) {
        text = '';
      }
    }
    out.push({ p, text: text || firstTemplate(p, i), fromAi: Boolean(text), variant: abVariant(p) });
  }
  return out;
}

/** Mensaje de respaldo (sin IA): corto, con el nombre y una pregunta. */
function templateMessage(p) {
  const name = firstName(p.businessName);
  const hola = name ? `Hola ${name}` : 'Hola';
  // 29 nov 2026: sin "Service Store VIP" (es la tienda de tecnología; confundía) y con algo de valor, no solo "¿cómo vas?".
  return `${hola}, te escribe Johan 🦁 Te puedo armar en 2 minutos un video de cómo respondería el asistente con TU menú, para que lo veas antes de decidir. ¿Te lo mando hoy o mañana en la mañana?`;
}

function waLink(p, text) {
  return `https://wa.me/${digits(p.phone)}?text=${encodeURIComponent(text)}`;
}

/**
 * @param {Array<object>} items  prospectos seleccionados
 * @param {(prompt: string) => Promise<string>} [writer]  devuelve el texto de la IA (o lanza)
 * @returns {Promise<Array<{ p: object, text: string, fromAi: boolean }>>}
 */
async function writeMessages(items, writer) {
  const out = [];
  for (const p of items) {
    let text = '';
    if (writer) {
      try {
        const technique = usesQuestions(p)
          ? 'TÉCNICA PREGUNTAR ANTES DEL PRECIO: no des precio. Según el próximo paso, haz la siguiente de estas preguntas que falte, una sola: qué quiere resolver con su WhatsApp, para cuándo lo necesita, o (de última y con rangos) cuánto pensaba invertir al mes, "¿algo como 40 mil, 65 mil o más?". Si ya respondió las 3, propón una llamada de 15 minutos con dos opciones de día y hora.'
          : 'Seguimiento normal: retoma con amabilidad y ofrece mostrarle el demo. Sin ofertas (nada de gratis, cupos, descuentos ni promociones).';
        const prompt = [
          'Escribe UN mensaje corto de WhatsApp (máximo 3 líneas, español de Colombia, cercano y profesional) para retomar el contacto con este prospecto.',
          'Lo firma Johan (asistentes de WhatsApp con IA para negocios). No uses el nombre "Service Store VIP". Termina con una pregunta concreta. Sin precios, sin inventar datos, sin comillas.',
          REENGAGE_RULE,
          AGREEMENT_RULE,
          technique,
          `Nombre: ${p.businessName}`,
          `Próximo paso acordado: ${p.nextStep || 'retomar la conversación'}`,
          `Contexto: ${p.priorityReason || 'sin contexto'}`,
          `Temperatura: ${p.temperature || 'sin dato'}`
        ].join('\n');
        text = String(await writer(prompt) || '').trim().replace(/^["“]|["”]$/g, '');
      } catch (_) {
        text = '';
      }
    }
    out.push({ p, text: text || templateMessage(p), fromAi: Boolean(text) });
  }
  return out;
}

/** Quién manda el plan: el servidor de Oracle si VENTAS_ENVIO=1, si no la tarea de Cowork del PC (como antes). */
function envioTexto(tipo) {
  if (process.env.VENTAS_ENVIO === '1') {
    return tipo === 'S'
      ? 'Se envían solos desde el 313 en el servidor, de 9:30 a 11:30, si pasan la revisión y el contacto ya respondió alguna vez'
      : 'se envían solos desde el 313 de 9:30 a 11:30, uno cada 4 a 9 minutos, si pasan la revisión';
  }
  return tipo === 'S'
    ? 'Los envía la tarea de Cowork desde tu WhatsApp si pasan la revisión'
    : 'la tarea de Cowork los envía de 9:30 a 11:30, uno cada 4 a 9 minutos, si pasan la revisión';
}

function formatPlan(planned, today) {
  if (!planned.length) return `🗓️ Plan de seguimiento ${today}\n✅ Hoy no hay contactos con seguimiento pendiente.`;
  const lines = [`🗓️ Plan de seguimiento ${today} — ${planned.length} contacto(s). ${envioTexto('S')}; el enlace es por si quieres mandar alguno tú:`];
  planned.forEach(({ p, text }, i) => {
    const icon = TEMP_ICON[p.temperature] || '⚪';
    const late = p.nextActionDate < today ? ` (vencía ${p.nextActionDate})` : '';
    lines.push('');
    lines.push(`S${i + 1}. ${icon} ${p.businessName}${late}`);
    if (p.nextStep) lines.push(`   👉 ${p.nextStep}`);
    lines.push(`   💬 ${text}`);
    lines.push(`   📲 ${waLink(p, text)}`);
  });
  return lines.join('\n');
}

function formatNew(planned, today) {
  // 21 dic 2026 (Johan): los envíos siguen hasta terminar los contactos que ya están cargados; después no se cargan más.
  if (!planned.length) return `🆕 Negocios nuevos ${today}\n✅ Ya no quedan negocios cargados por contactar. Por ahora no se cargan más: el plan sigue solo con los seguimientos.`;
  const lines = [`🆕 ${planned.length} negocios nuevos para hoy (${envioTexto('N')}):`];
  planned.forEach(({ p, text }, i) => {
    const extra = [p.businessType, p.zone || p.city, p.googleRating ? `⭐ ${p.googleRating}` : ''].filter(Boolean).join(' · ');
    lines.push('');
    lines.push(`N${i + 1}. ${p.businessName}${extra ? ` — ${extra}` : ''} · ${abVariant(p) === 'dolor' ? '😣 A: dolor' : '✨ B: deseo'}`);
    lines.push(`   💬 ${text}`);
    lines.push(`   📲 ${waLink(p, text)}`);
  });
  lines.push('');
  lines.push('Si responden: no des el precio todavía. 1) ¿Qué quieres resolver? 2) ¿Para cuándo? 3) ¿Cuánto pensabas invertir al mes? (con rangos). Luego, llamada de 15 min.');
  lines.push('🤝 Regla: cada conversación termina en un ACUERDO concreto (qué sigue y cuándo, con día y hora). Nada de "cualquier cosa me avisas".');
  return lines.join('\n');
}

/** Registro de negocios ya sugeridos (en el servidor, fuera del repo). */
function fileStore(file = path.join(__dirname, '..', 'data', 'ventas_sugeridos.json')) {
  return {
    load() {
      try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return {}; }
    },
    save(data) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data, null, 1));
    }
  };
}

// ---- Para revisar (20 dic 2026) -------------------------------------------------------------------------------------
// Johan: "si ya va más de 2 o 3 veces, para el seguimiento necesitamos validar otros mensajes, porque los que estamos
// enviando no están funcionando, o qué oferta de valor podemos brindarles para cerrar". A quien ya lleva
// VENTAS_MAX_SEGUIMIENTOS (2) seguimientos enviados no se le manda otro igual: el plan le propone a Johan un mensaje
// NUEVO con una oferta de valor, y él decide si lo manda (no se envía solo).
const MAX_SEGUIMIENTOS = Number(process.env.VENTAS_MAX_SEGUIMIENTOS) > 0 ? Number(process.env.VENTAS_MAX_SEGUIMIENTOS) : 2;
const VALUE_OFFERS = [
  'un video corto de cómo contestaría el asistente con SU agenda y SUS preguntas de siempre, hecho para ellos',
  '7 días de prueba gratis en su propio WhatsApp, sin compromiso, y si no le sirve se desconecta',
  'instalarlo yo mismo y dejarlo funcionando en una videollamada de 20 minutos, sin que tenga que aprender nada',
  'un mes gratis a cambio de contar su experiencia en un video corto si le sirvió'
];

/** Mensaje nuevo de respaldo (sin IA) para quien ya lleva varios seguimientos: otra oferta de valor, no lo mismo. */
function reviewTemplate(p, i = 0) {
  const name = firstName(p.businessName);
  const oferta = VALUE_OFFERS[(Number(p.id) || i) % VALUE_OFFERS.length];
  return `${name ? `Hola ${name}` : 'Hola'}, soy Johan 🦁 No te quiero llenar de mensajes, así que te propongo algo distinto: ${oferta}. Si no es el momento, me dices y te escribo más adelante. ¿Te sirve que lo hagamos esta semana?`;
}

async function writeReviewMessages(items, writer) {
  const out = [];
  for (const [i, { p, count }] of items.entries()) {
    let text = '';
    if (writer) {
      try {
        const prompt = [
          `Este prospecto ya recibió ${count} mensajes de seguimiento y no se ha cerrado: los mensajes que le mandamos no están funcionando.`,
          'Escribe UN mensaje nuevo de WhatsApp (máximo 3 líneas, español de Colombia, cercano) que NO repita "retomar lo que hablamos". Ofrece UNA de estas ofertas de valor, la que mejor le sirva: ' + VALUE_OFFERS.join('; ') + '.',
          'REGLAS: sin precios, sin enlaces, sin comillas, sin inventar datos del negocio. Termina con una pregunta para acordar el siguiente paso con fecha. Lo firma Johan; no uses "Service Store VIP".',
          AGREEMENT_RULE,
          `Nombre: ${p.businessName}`,
          `Próximo paso que tenía: ${p.nextStep || 'sin dato'}`,
          `Contexto: ${p.priorityReason || 'sin contexto'}`
        ].join('\n');
        text = String(await writer(prompt) || '').trim().replace(/^["“]|["”]$/g, '');
        if (/https?:\/\/|\$\s?\d/.test(text)) text = '';
      } catch (_) {
        text = '';
      }
    }
    out.push({ p, count, text: text || reviewTemplate(p, i), fromAi: Boolean(text) });
  }
  return out;
}

function formatReview(items, today) {
  if (!items.length) return '';
  const lines = [`🔁 Para revisar ${today}: ${items.length} prospecto(s) ya llevan ${MAX_SEGUIMIENTOS} o más seguimientos sin cerrar. Lo que les mandamos no está funcionando, así que no les sale otro igual. Te propongo un mensaje nuevo con una oferta de valor; no se envía solo, lo mandas tú si te gusta:`];
  items.forEach(({ p, count, text }, i) => {
    lines.push('');
    lines.push(`R${i + 1}. ${TEMP_ICON[p.temperature] || '⚪'} ${p.businessName} · ${count} seguimientos`);
    lines.push(`   💬 ${text}`);
    lines.push(`   📲 ${waLink(p, text)}`);
  });
  return lines.join('\n');
}

/** Lo que la tarea de envío del servidor necesita de cada mensaje del plan (se guarda en data/plan_ventas/<fecha>.json). */
function planItems(today, groups) {
  const out = [];
  for (const [prefix, list] of groups) {
    list.forEach(({ p, text }, i) => out.push({
      code: `${prefix}${i + 1}`, prospectId: p.id, businessName: p.businessName, phone: p.phone, stage: p.stage,
      lastOutreachSentAt: p.lastOutreachSentAt || null, text
    }));
  }
  return out;
}

// ---- Revisión antes del plan (21 dic 2026) ---------------------------------------------------------------------------
// Johan: "Oracle hace los mensajes y Code es el que envía los mensajes ... están enviando mensajes repetidos". El plan
// lo arma Oracle y lo puede mandar la tarea de Cowork del PC (que lee las notas PLAN del CRM) o el envío del servidor.
// Por eso la revisión va AQUÍ, en el plan: lo que no debe salir no entra al plan, lo mande quien lo mande.
//  - Seguimiento y promo: solo a quien respondió una PERSONA (la IA distingue el saludo automático).
//  - Negocio nuevo: solo si no hay chat en el CRM NI en el 313 (la campaña por CSV de agosto no está en el CRM).
// Técnico: validación en el productor (producer-side validation), no en cada consumidor. Para recordarlo: "si no está
// en la lista del mercado, nadie lo compra".

/** Seguimientos y promo: se quedan solo los que respondió una persona. */
async function revisarRespuestas(lista, client, juez, today, nota) {
  const quedan = [];
  for (const p of lista) {
    let mensajes = [];
    try {
      const h = typeof client.listMessages === 'function' ? await client.listMessages(p.id) : null;
      mensajes = h && h.success && Array.isArray(h.data) ? h.data : [];
    } catch (_) { mensajes = []; }
    const r = await respondioDeVerdad(mensajes, { juez });
    if (r.real) { quedan.push(p); continue; }
    if (r.real === null) { nota.sinConfirmar.push(p.businessName); continue; }
    const soloAuto = mensajes.some((m) => m && m.direction === 'INBOUND');
    (soloAuto ? nota.soloAutomatico : nota.sinRespuesta).push(p.businessName);
    const paso = soloAuto ? `Sin seguimiento: solo contestó su mensaje automático (${r.motivo})` : 'Sin seguimiento: no respondió el primer mensaje';
    try { await client.updateNextAction(p.id, paso, '2027-12-31'); } catch (_) { /* el CRM es un extra: igual no entra al plan */ }
  }
  return quedan;
}

/** Negocios nuevos: se saltan los que ya tienen chat (CRM o 313). Sin forma de mirar el 313, no entra ninguno. */
async function revisarNuevos(candidatos, limit, client, wa, today, nota) {
  const quedan = [];
  if (!wa || typeof wa.historial !== 'function') { nota.sin313 = true; return quedan; }
  for (const p of candidatos) {
    if (quedan.length >= limit) break;
    let crm = [];
    try {
      const h = typeof client.listMessages === 'function' ? await client.listMessages(p.id) : null;
      crm = h && h.success && Array.isArray(h.data) ? h.data : [];
    } catch (_) { crm = []; }
    let previos = crm.length;
    if (!previos) {
      try { previos = await wa.historial(mobile(p.phone)); } catch (_) { nota.sin313 = true; return quedan; }
    }
    if (previos > 0) {
      nota.yaContactados.push(p.businessName);
      try { await client.updateNextAction(p.id, 'Revisar: ya tenía chat de antes (campaña por CSV o 313); no es negocio nuevo', '2027-12-31'); } catch (_) { /* extra */ }
      continue;
    }
    quedan.push(p);
  }
  return quedan;
}

function formatRevision(nota) {
  const lineas = [];
  if (nota.soloAutomatico.length) lineas.push(`Sin seguimiento porque solo contestaron su mensaje automático: ${nota.soloAutomatico.join(', ')}`);
  if (nota.sinRespuesta.length) lineas.push(`Sin seguimiento porque no respondieron: ${nota.sinRespuesta.join(', ')}`);
  if (nota.sinConfirmar.length) lineas.push(`Fuera del plan porque no pude confirmar si respondió una persona (sin IA): ${nota.sinConfirmar.join(', ')}`);
  if (nota.yaContactados.length) lineas.push(`No van como nuevos porque ya tenían chat de antes: ${nota.yaContactados.join(', ')}`);
  if (nota.sin313) lineas.push('⚠️ No pude revisar el chat del 313 en Evolution: hoy no van negocios nuevos.');
  return lineas.length ? ['🧹 Revisión antes del plan', ...lineas].join('\n') : '';
}

/**
 * @param {{ listProspects: Function }} client
 * @param {{ today: string, writer?: Function, limit?: number, newLimit?: number, store?: { load: Function, save: Function },
 *   revisar?: { wa?: object|null, juez?: Function } }} opts  revisar: prende la revisión antes del plan (en el servidor
 *   siempre va; las pruebas viejas no la pasan)
 */
async function generateFollowUpPlan(client, opts) {
  const res = await client.listProspects();
  if (!res.success) return { success: false, error: res.error };
  // La promo va primero y sus prospectos no se repiten en el seguimiento normal del mismo día.
  let promo = [];
  const promoStore = opts.promoStore || fileStore(path.join(__dirname, '..', 'data', 'promo_fundadores.json'));
  const promoSent = promoStore.load() || {};
  const revisar = opts.revisar || null;
  const nota = { soloAutomatico: [], sinRespuesta: [], sinConfirmar: [], yaContactados: [], sin313: false };
  let promoPicked = selectPromo(res.data, { today: opts.today, sent: promoSent, env: opts.env || process.env });
  if (revisar) promoPicked = await revisarRespuestas(promoPicked, client, revisar.juez, opts.today, nota);
  if (promoPicked.length) {
    promo = await writePromoMessages(promoPicked, opts.writer);
    for (const { p } of promo) promoSent[p.id] = opts.today;
    promoStore.save(promoSent);
  }
  const promoIds = new Set(promo.map(({ p }) => p.id));
  // Los que ya llevan 2 seguimientos enviados (según la tarea de envío del servidor) van a "para revisar".
  const enviadosStore = opts.enviadosStore || require('./salesSender').fileStore();
  const enviados = enviadosStore.load() || {};
  const { seguimientosEnviados } = require('./salesSender');
  let dueAll = selectDue(res.data.filter((p) => !promoIds.has(p && p.id)), opts.today, Infinity);
  if (revisar) dueAll = await revisarRespuestas(dueAll, client, revisar.juez, opts.today, nota);
  const toReview = dueAll.filter((p) => seguimientosEnviados(enviados, p.id) >= MAX_SEGUIMIENTOS)
    .map((p) => ({ p, count: seguimientosEnviados(enviados, p.id) }));
  const reviewIds = new Set(toReview.map(({ p }) => p.id));
  const due = dueAll.filter((p) => !reviewIds.has(p.id)).slice(0, opts.limit === undefined ? DEFAULT_LIMIT : opts.limit);
  const planned = await writeMessages(due, opts.writer);
  const review = await writeReviewMessages(toReview, opts.writer);
  const parts = [formatPromo(promo, opts.today), formatPlan(planned, opts.today), formatReview(review, opts.today)].filter(Boolean);
  let fresh = [];
  const newLimit = opts.newLimit === undefined ? DEFAULT_NEW_LIMIT : opts.newLimit;
  if (newLimit > 0) {
    const store = opts.store || fileStore();
    const suggested = store.load() || {};
    // Con revisión se piden más candidatos, porque algunos ya tenían chat de antes y se saltan.
    const picked = revisar
      ? await revisarNuevos(selectNew(res.data, { limit: newLimit * 4, suggested, today: opts.today }), newLimit, client, revisar.wa, opts.today, nota)
      : selectNew(res.data, { limit: newLimit, suggested, today: opts.today });
    fresh = await writeFirstMessages(picked, opts.writer, opts.aprendizaje || null);
    for (const { p } of fresh) suggested[p.id] = opts.today;
    if (fresh.length) store.save(suggested);
    parts.push(formatNew(fresh, opts.today));
  }
  // Prueba A/B en el CRM: cada negocio nuevo queda etiquetado con su versión (ab-dolor / ab-deseo) y el plan muestra
  // cuántos respondieron a cada una (por etapa o temperatura en el CRM).
  if (typeof client.updateTags === 'function') {
    for (const { p, variant } of fresh) {
      const tags = Array.isArray(p.tags) ? p.tags.filter((t) => !/^ab-/.test(t)) : [];
      try { await client.updateTags(p.id, [...tags, AB_TAG(variant)]); } catch (_) { /* la etiqueta es un extra */ }
    }
  }
  const revision = formatRevision(nota);
  if (revision) parts.push(revision);
  const ab = formatAb(abReport(res.data));
  if (ab) parts.push(ab);
  // Cada mensaje queda como nota en el CRM con su código ("PLAN 2026-11-30 S1: …"): la tarea de Cowork los lee de ahí y
  // los envía desde el WhatsApp de Johan cuando él dice "sí" (29 nov 2026). Si una nota falla, el plan igual sale.
  let logged = 0;
  if (typeof client.addNote === 'function') {
    const all = [...promo.map((x, i) => ({ ...x, code: `P${i + 1}` })), ...planned.map((x, i) => ({ ...x, code: `S${i + 1}` })), ...fresh.map((x, i) => ({ ...x, code: `N${i + 1}` }))];
    for (const { p, text, code } of all) {
      try {
        const r = await client.addNote(p.id, planNote(opts.today, code, text));
        if (r && r.success) logged++;
      } catch (_) { /* la nota es un extra: el plan sigue */ }
    }
  }
  for (const { p, text } of review) {
    try { if (typeof client.addNote === 'function') await client.addNote(p.id, `PROPUESTA ${opts.today}: ${text}`); } catch (_) { /* extra */ }
  }
  // El plan queda en el servidor para la tarea de envío (scripts/enviarPlanVentas.js). Si no se puede guardar, el plan
  // igual sale por Telegram y la tarea de envío avisa que no encontró plan.
  let planGuardado = null;
  if (opts.planDir !== false) {
    try {
      planGuardado = require('./salesSender').guardarPlan(opts.today, planItems(opts.today, [['P', promo], ['S', planned], ['N', fresh]]), opts.planDir);
    } catch (_) { planGuardado = null; }
  }
  return { success: true, data: parts.join('\n\n'), count: planned.length, newCount: fresh.length, promoCount: promo.length, reviewCount: review.length, logged, planGuardado };
}

/** Nota del plan en el CRM. La tarea de envío busca exactamente este formato: "PLAN <fecha> <código>: <mensaje>". */
function planNote(today, code, text) {
  return `PLAN ${today} ${code}: ${text}`;
}

/** Escritor con Gemini (el mismo modelo del informe de ventas). Sin clave: sin IA. */
function geminiWriter() {
  if (!process.env.GEMINI_API_KEY) return undefined;
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: geminiModel() });
  return async (prompt) => (await model.generateContent(prompt)).response.text();
}

/** Hoy en Bogotá, YYYY-MM-DD. */
function todayBogota(now = new Date()) {
  return new Date(now.getTime() - 5 * 3600000).toISOString().slice(0, 10);
}

module.exports = {
  selectionRank, nicheOffer, CITAS,
  generateFollowUpPlan, selectDue, writeMessages, formatPlan, templateMessage, waLink, digits, geminiWriter, todayBogota,
  selectNew, writeFirstMessages, formatNew, cabeEnTresLineas, guiaAprendizaje, revisarRespuestas, revisarNuevos, formatRevision, planNote, REENGAGE_RULE, firstTemplate, usesQuestions, chainKey, mobile, fileStore, TECHNIQUE_SINCE, AGREEMENT_RULE, HELADERIA, nicheRank, NICHE_PAIN, NICHE_DESIRE, abVariant, abReport, formatAb, businessFacts,
  PROMO, promoActive, selectPromo, promoTemplate, writePromoMessages, formatPromo,
  reviewTemplate, writeReviewMessages, formatReview, planItems, MAX_SEGUIMIENTOS, VALUE_OFFERS, DEFAULT_NEW_LIMIT
};
