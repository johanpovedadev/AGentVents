/**
 * Analista de los mensajes de ventas (Johan, 21 dic 2026: "Necesitamos que los agentes validen cuáles funcionan y
 * cuáles no, por qué no están funcionando, todas las estadísticas... mirar un patrón de cuáles fueron los que sí
 * respondieron, qué mensajes le enviamos y guiarnos por esos, porque los últimos que hemos enviado ninguno lo han
 * respondido").
 *
 * En fácil: lee en el CRM cada negocio al que le escribimos por el 313, mira el PRIMER mensaje que le mandamos y qué
 * pasó después: si contestó una persona, si solo llegó su saludo automático, o si no dijo nada. Con eso cuenta cuántos
 * respondieron por cada tipo de mensaje (corto o largo, con pregunta o sin ella, con oferta o sin ella, de mañana o de
 * tarde, por nicho y por versión de la prueba A/B) y muestra los mensajes que SÍ tuvieron respuesta. Los mejores quedan
 * guardados para que el plan de la mañana escriba los primeros mensajes guiándose por ellos.
 *
 * Reglas del ecosistema:
 *  - Los números salen del CRM, nunca de la IA (regla 20). La IA solo hace dos cosas: decir si respondió una persona o
 *    un automático (services/respuestaReal.js, el mismo juez del PR #65) y, si hay llave, escribir la lectura del patrón
 *    marcada como lectura de la IA.
 *  - Sin IA no se adivina: quien escribió algo queda como "no se sabe" y no cuenta como respuesta ni como silencio.
 *  - Pruebas siempre con IA simulada.
 *
 * Técnico: análisis de cohortes por atributo del mensaje (tasa de respuesta por grupo) con un clasificador LLM como
 * etiqueta de resultado. Para recordarlo: "no preguntes qué mensaje te gusta, pregunta a cuál le contestaron".
 */

const fs = require('fs');
const path = require('path');
const { respondioDeVerdad } = require('./respuestaReal');
const { nicheRank, abVariant } = require('./followUpPlan');

const NICHOS = ['Citas (salones, spa, consultorios)', 'Heladerías', 'Comida rápida', 'Panaderías', 'Otra comida', 'Otros'];
const AVANZO = new Set(['DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION', 'CLIENTE_ACTIVO', 'CERRADO_GANADO']);
const MIN_GRUPO = 5;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function ts(m) {
  const t = Date.parse(m && m.sentAt);
  return Number.isNaN(t) ? 0 : t;
}

function ordenados(mensajes) {
  return (Array.isArray(mensajes) ? mensajes : [])
    .filter((m) => m && (m.direction === 'INBOUND' || m.direction === 'OUTBOUND'))
    .slice()
    .sort((a, b) => ts(a) - ts(b));
}

/** Hora y día en Bogotá (UTC-5, sin horario de verano). */
function bogota(ms) {
  const d = new Date(ms - 5 * 3600 * 1000);
  return { hora: d.getUTCHours(), dia: d.getUTCDay(), fecha: d.toISOString().slice(0, 10) };
}

function franja(hora) {
  if (hora < 11) return 'mañana (antes de 11)';
  if (hora < 14) return 'mediodía (11 a 2)';
  if (hora < 18) return 'tarde (2 a 6)';
  return 'noche (después de 6)';
}

function palabras(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

/** Atributos del mensaje que se pueden medir sin IA (son NUESTROS mensajes, no los del cliente). */
function rasgos(text, sentAt, p) {
  const t = String(text || '');
  const n = palabras(t);
  const { hora, dia } = bogota(sentAt);
  return {
    largo: n <= 45 ? 'corto (hasta 45 palabras)' : n <= 80 ? 'medio (46 a 80)' : 'largo (más de 80)',
    pregunta: /\?/.test(t) ? 'termina o lleva pregunta' : 'sin pregunta',
    oferta: /gratis|cupo|fundador|descuento|promo|prueba sin costo|sin costo|\$\s?\d|\d+\.?\d*\s?mil\b/i.test(t) ? 'con oferta o precio' : 'sin oferta ni precio',
    enlace: /https?:\/\/|wa\.me/i.test(t) ? 'con enlace' : 'sin enlace',
    franja: franja(hora),
    dia: dia === 0 || dia === 6 ? 'fin de semana' : 'entre semana',
    diaNombre: DIAS[dia],
    nicho: NICHOS[nicheRank(p || {})],
    ab: Array.isArray(p && p.tags) && p.tags.find((x) => /^ab-/.test(x)) ? p.tags.find((x) => /^ab-/.test(x)).slice(3) : 'sin prueba A/B'
  };
}

/**
 * Lo que pasó con UN negocio: el primer mensaje que le mandamos y qué contestó.
 * @returns {Promise<null|{p, primero, enviadoEn, seguimientos, resultado, motivo, avanzo, rasgos}>}
 *   resultado: 'persona' | 'automatico' | 'nada' | 'no-se-sabe'
 */
async function analizarProspecto(p, mensajes, { juez } = {}) {
  const lista = ordenados(mensajes);
  const iPrimero = lista.findIndex((m) => m.direction === 'OUTBOUND' && String(m.body || '').trim());
  if (iPrimero < 0) return null;
  // Si el negocio nos escribió ANTES de nuestro primer mensaje, no fue un mensaje en frío: no se mide aquí.
  if (lista.slice(0, iPrimero).some((m) => m.direction === 'INBOUND')) return null;
  const primero = lista[iPrimero];
  const despues = lista.slice(iPrimero);
  const seguimientos = despues.filter((m, i) => i > 0 && m.direction === 'OUTBOUND').length;
  let resultado = 'nada';
  let motivo = 'no ha escrito nada';
  if (despues.some((m) => m.direction === 'INBOUND' && String(m.body || '').trim())) {
    const r = await respondioDeVerdad(despues, { juez });
    resultado = r.real === true ? 'persona' : r.real === false ? 'automatico' : 'no-se-sabe';
    motivo = r.motivo;
  }
  return {
    p,
    primero: String(primero.body || ''),
    enviadoEn: ts(primero),
    seguimientos,
    resultado,
    motivo,
    avanzo: AVANZO.has(p && p.stage),
    rasgos: rasgos(primero.body, ts(primero), p)
  };
}

function tasa(a, n) {
  return n ? Math.round((a / n) * 100) : 0;
}

/** Cuenta por grupo de un rasgo: enviados (con resultado conocido), respondieron (persona), automáticos. */
function porRasgo(casos, clave) {
  const out = {};
  for (const c of casos) {
    if (c.resultado === 'no-se-sabe') continue;
    const g = c.rasgos[clave];
    out[g] = out[g] || { enviados: 0, respondieron: 0, automaticos: 0 };
    out[g].enviados++;
    if (c.resultado === 'persona') out[g].respondieron++;
    if (c.resultado === 'automatico') out[g].automaticos++;
  }
  return out;
}

const RASGOS = [
  ['nicho', 'Por nicho'],
  ['largo', 'Por largo del primer mensaje'],
  ['oferta', 'Oferta o precio en el primer mensaje'],
  ['pregunta', 'Pregunta en el primer mensaje'],
  ['franja', 'Hora de envío'],
  ['dia', 'Día de envío'],
  ['ab', 'Prueba A/B (dolor o deseo)']
];

/**
 * Patrón: los grupos que responden claramente más o menos que el promedio, con al menos MIN_GRUPO mensajes.
 * Solo cifras del CRM: "con pregunta 3 de 8 (38 %) contra 9 % del total".
 */
function patron(casos, total) {
  const base = tasa(total.respondieron, total.conResultado);
  const hallazgos = [];
  for (const [clave] of RASGOS) {
    const grupos = porRasgo(casos, clave);
    for (const [g, x] of Object.entries(grupos)) {
      if (x.enviados < MIN_GRUPO) continue;
      const t = tasa(x.respondieron, x.enviados);
      if (t >= base + 10 && x.respondieron >= 2) hallazgos.push({ tipo: 'mejor', clave, grupo: g, ...x, tasa: t });
      else if (x.respondieron === 0 && x.enviados >= MIN_GRUPO * 2) hallazgos.push({ tipo: 'peor', clave, grupo: g, ...x, tasa: t });
    }
  }
  return { base, hallazgos };
}

/**
 * Corre el análisis sobre el CRM.
 * @param {{ listProspects: Function, listMessages: Function }} client  lionPlatformClient
 * @param {{ juez?: Function, desde?: string, hoy?: string, maxIa?: number }} opts
 */
async function analizar(client, { juez, desde, hoy, maxIa = 200 } = {}) {
  const res = await client.listProspects();
  if (!res || !res.success) return { success: false, error: (res && res.error) || 'no se pudo leer el CRM' };
  const prospectos = Array.isArray(res.data) ? res.data : [];
  const desdeMs = desde ? Date.parse(`${desde}T00:00:00-05:00`) : 0;
  const casos = [];
  let llamadasIa = 0;
  let sinMensajes = 0;
  // Juez con tope: si el CRM es grande, la IA no se llama más de maxIa veces por corrida.
  const juezConTope = typeof juez === 'function'
    ? async (prompt) => { if (llamadasIa >= maxIa) throw new Error('tope de IA'); llamadasIa++; return juez(prompt); }
    : undefined;
  for (const p of prospectos) {
    if (!p || !p.id) continue;
    const contactado = p.lastOutreachSentAt ? Date.parse(p.lastOutreachSentAt) : 0;
    if (desdeMs && contactado && contactado < desdeMs) continue;
    let r;
    try { r = await client.listMessages(p.id); } catch (_) { r = null; }
    const mensajes = r && r.success && Array.isArray(r.data) ? r.data : [];
    if (!mensajes.length) { if (contactado) sinMensajes++; continue; }
    const caso = await analizarProspecto(p, mensajes, { juez: juezConTope });
    if (!caso || (desdeMs && caso.enviadoEn < desdeMs)) continue;
    casos.push(caso);
  }
  casos.sort((a, b) => b.enviadoEn - a.enviadoEn);
  const total = {
    contactados: casos.length,
    respondieron: casos.filter((c) => c.resultado === 'persona').length,
    automaticos: casos.filter((c) => c.resultado === 'automatico').length,
    nada: casos.filter((c) => c.resultado === 'nada').length,
    noSeSabe: casos.filter((c) => c.resultado === 'no-se-sabe').length,
    avanzaron: casos.filter((c) => c.avanzo).length,
    sinMensajes
  };
  total.conResultado = total.contactados - total.noSeSabe;
  return { success: true, casos, total, patron: patron(casos, total), hoy: hoy || bogota(Date.now()).fecha, llamadasIa };
}

function corto(text, n = 220) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Racha de los últimos enviados: cuántos de los más recientes (con resultado) no tuvieron respuesta de una persona. */
function rachaSinRespuesta(casos) {
  let n = 0;
  for (const c of casos) {
    if (c.resultado === 'no-se-sabe') continue;
    if (c.resultado === 'persona') break;
    n++;
  }
  return n;
}

/** El informe para Telegram (Jarvis). Corto arriba, detalle abajo. */
function formatInforme(a, { lecturaIa } = {}) {
  const t = a.total;
  if (!t.contactados) {
    return `📊 Mensajes de ventas (al ${a.hoy})\nNo encontré negocios con mensajes del 313 en el CRM${t.sinMensajes ? ` (${t.sinMensajes} marcados como contactados no tienen el chat en el CRM)` : ''}.`;
  }
  const L = [];
  L.push(`📊 Mensajes de ventas: qué funciona (al ${a.hoy})`);
  L.push(`Le escribimos en frío a ${t.contactados} negocios. Respondió una persona en ${t.respondieron} (${tasa(t.respondieron, t.conResultado)} %). Solo su automático: ${t.automaticos}. Nada: ${t.nada}.${t.avanzaron ? ` Pasaron a demo o más: ${t.avanzaron}.` : ''}`);
  if (t.noSeSabe) L.push(`❔ ${t.noSeSabe} escribieron algo y no se pudo saber si fue una persona (sin IA): no cuentan.`);
  const racha = rachaSinRespuesta(a.casos);
  if (racha >= 5) L.push(`⚠️ Los últimos ${racha} primeros mensajes no tuvieron respuesta de una persona.`);

  const { base, hallazgos } = a.patron;
  if (hallazgos.length) {
    L.push('');
    L.push(`🔎 Patrón (contra el ${base} % del total):`);
    for (const h of hallazgos) {
      L.push(`${h.tipo === 'mejor' ? '✅' : '❌'} ${h.grupo}: ${h.respondieron} de ${h.enviados} (${h.tasa} %)`);
    }
  } else {
    L.push('');
    L.push(`🔎 Patrón: todavía no hay un grupo que se separe del resto (se mira con ${MIN_GRUPO}+ mensajes por grupo).`);
  }

  L.push('');
  L.push('📈 Detalle (respondieron / enviados):');
  for (const [clave, titulo] of RASGOS) {
    const grupos = Object.entries(porRasgo(a.casos, clave));
    if (!grupos.length) continue;
    L.push(`${titulo}: ${grupos.map(([g, x]) => `${g} ${x.respondieron}/${x.enviados}`).join(' · ')}`);
  }

  const ganadores = a.casos.filter((c) => c.resultado === 'persona').slice(0, 5);
  L.push('');
  if (ganadores.length) {
    L.push('💬 Primeros mensajes que SÍ tuvieron respuesta:');
    for (const c of ganadores) {
      L.push(`• ${c.p.businessName || 'Negocio'} (${c.rasgos.nicho}, ${bogota(c.enviadoEn).fecha}): «${corto(c.primero)}»`);
    }
  } else {
    L.push('💬 Ningún primer mensaje tuvo respuesta de una persona todavía.');
  }
  const ultimos = a.casos.filter((c) => c.resultado !== 'persona' && c.resultado !== 'no-se-sabe').slice(0, 3);
  if (ultimos.length) {
    L.push('');
    L.push('🔇 Los últimos sin respuesta de una persona:');
    for (const c of ultimos) {
      L.push(`• ${c.p.businessName || 'Negocio'} (${bogota(c.enviadoEn).fecha}, ${c.resultado === 'automatico' ? 'solo su automático' : 'nada'}): «${corto(c.primero, 140)}»`);
    }
  }
  if (lecturaIa) {
    L.push('');
    L.push(`🤖 Lectura de la IA (opinión, no cifra): ${lecturaIa}`);
  }
  return L.join('\n');
}

/** Pide a la IA una lectura corta de por qué unos sí y otros no. Solo con ejemplos reales; sin IA, null. */
async function lecturaPatron(a, writer) {
  if (typeof writer !== 'function') return null;
  const si = a.casos.filter((c) => c.resultado === 'persona').slice(0, 8);
  const no = a.casos.filter((c) => c.resultado === 'nada' || c.resultado === 'automatico').slice(0, 12);
  if (!si.length || no.length < 3) return null;
  const prompt = [
    'Eres analista de ventas por WhatsApp. Johan le escribe en frío a negocios de Bogotá para ofrecer un asistente de WhatsApp con IA.',
    'Abajo están primeros mensajes REALES: unos tuvieron respuesta de una persona y otros no. Di en máximo 3 frases cortas, en español sencillo, qué tienen en común los que sí y qué cambiar en los próximos. No inventes cifras: no uses números ni porcentajes.',
    '',
    'SÍ RESPONDIERON:',
    ...si.map((c) => `- (${c.rasgos.nicho}, ${c.rasgos.franja}) ${corto(c.primero, 400)}`),
    '',
    'NO RESPONDIERON:',
    ...no.map((c) => `- (${c.rasgos.nicho}, ${c.rasgos.franja}) ${corto(c.primero, 400)}`)
  ].join('\n');
  try {
    const txt = String(await writer(prompt) || '').replace(/\s+/g, ' ').trim();
    if (!txt || /\d+\s?%/.test(txt)) return null;
    return corto(txt, 500);
  } catch (_) {
    return null;
  }
}

const PATRON_FILE = path.join(__dirname, '..', 'data', 'ventas_patron.json');

/** Guarda los primeros mensajes que sí tuvieron respuesta, para que el plan de la mañana se guíe por ellos. */
function guardarPatron(a, file = PATRON_FILE) {
  const ejemplos = a.casos.filter((c) => c.resultado === 'persona').slice(0, 5)
    .map((c) => ({ texto: c.primero, nicho: c.rasgos.nicho, fecha: bogota(c.enviadoEn).fecha }));
  const data = { actualizado: a.hoy, base: a.patron.base, ejemplos, hallazgos: a.patron.hallazgos.map(({ tipo, grupo, respondieron, enviados }) => ({ tipo, grupo, respondieron, enviados })) };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 1));
  return data;
}

/**
 * Lo que el plan de la mañana le dice a la IA al escribir un primer mensaje: los ejemplos que sí funcionaron.
 * Con menos de 2 ejemplos no dice nada (no hay de dónde guiarse).
 */
function guiaParaPrimerMensaje(file = PATRON_FILE) {
  let data = null;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return ''; }
  const ej = data && Array.isArray(data.ejemplos) ? data.ejemplos.filter((e) => e && e.texto) : [];
  if (ej.length < 2) return '';
  return [
    'GUÍA REAL: estos primeros mensajes SÍ tuvieron respuesta de una persona. Guíate por su estilo, su largo y su forma de preguntar; no los copies ni copies sus datos:',
    ...ej.slice(0, 3).map((e) => `- ${corto(e.texto, 300)}`)
  ].join('\n');
}

module.exports = {
  analizar, analizarProspecto, rasgos, porRasgo, patron, formatInforme, lecturaPatron, guardarPatron, guiaParaPrimerMensaje,
  rachaSinRespuesta, bogota, franja, PATRON_FILE, MIN_GRUPO
};
