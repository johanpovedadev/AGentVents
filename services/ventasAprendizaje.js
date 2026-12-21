/**
 * Qué mensajes de ventas funcionan y cuáles no (Johan, 21 dic 2026: "necesitamos que los agentes validen cuáles
 * funcionan y cuáles no, por qué no están funcionando, todas las estadísticas ... mirar un patrón de cuáles fueron los
 * que sí respondieron, qué mensajes le enviamos y guiarnos por esos, porque los últimos que hemos enviado ninguno lo
 * han respondido").
 *
 * En fácil: toma cada negocio al que le escribimos, mira el PRIMER mensaje que le mandamos y qué pasó después: si
 * contestó una persona, si solo llegó su saludo automático, si llegó a demo o si nunca contestó. Con eso arma las
 * cuentas (por versión A/B, por tipo de negocio, por mes, con o sin oferta, largo o corto) y guarda los mensajes que SÍ
 * funcionaron para que el plan de la mañana escriba los nuevos guiándose por ellos.
 *
 * Reglas: las cifras salen de las conversaciones, nunca de la IA (AGENTS.md, regla 5). La IA solo decide si respondió
 * una persona (services/respuestaReal.js) y, si se le pide, escribe en palabras lo que ve en esas cifras.
 *
 * Técnico: análisis de conversión por cohortes (cohort analysis) con caché por conversación para no repetir llamadas a
 * la IA. Para recordarlo: "contar antes de opinar".
 */

const fs = require('fs');
const path = require('path');
const { respondioDeVerdad } = require('./respuestaReal');
const { traeOferta } = require('./salesSender');

const DEMO_STAGES = new Set(['DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION', 'CLIENTE_ACTIVO', 'CERRADO_GANADO']);
const MAX_EJEMPLOS = 3;

function ordenados(mensajes) {
  return (Array.isArray(mensajes) ? mensajes : [])
    .filter((m) => m && (m.direction === 'INBOUND' || m.direction === 'OUTBOUND') && String(m.body || '').trim())
    .sort((a, b) => (Date.parse(a.sentAt) || 0) - (Date.parse(b.sentAt) || 0));
}

function palabras(t) {
  return String(t || '').trim().split(/\s+/).filter(Boolean).length;
}

/** Rasgos del primer mensaje: lo que se puede comparar entre los que funcionaron y los que no. */
function rasgos(texto) {
  const t = String(texto || '');
  return {
    largo: palabras(t) <= 60 ? 'corto (≤60 palabras)' : 'largo (>60 palabras)',
    oferta: traeOferta(t) ? 'con oferta' : 'sin oferta',
    precio: /\$\s?\d|mil pesos|\d+\s?mil\b/i.test(t) ? 'con precio' : 'sin precio',
    enlace: /https?:|wa\.me|www\./i.test(t) ? 'con enlace' : 'sin enlace',
    pregunta: /\?\s*$/.test(t.trim()) ? 'termina en pregunta' : 'no termina en pregunta',
    firma: /service store vip/i.test(t) ? 'firma Service Store VIP' : 'firma Johan'
  };
}

/**
 * Resultado de UNA conversación.
 * @returns {Promise<object|null>} null si nunca le escribimos.
 */
async function analizarUno(p, mensajes, { juez, cache = {} } = {}) {
  const lista = ordenados(mensajes);
  const primero = lista.find((m) => m.direction === 'OUTBOUND');
  if (!primero) return null;
  const despues = lista.filter((m) => (Date.parse(m.sentAt) || 0) >= (Date.parse(primero.sentAt) || 0));
  const clave = `${p.id}:${despues.length}:${despues.length ? despues[despues.length - 1].sentAt : ''}`;
  let resultado;
  if (DEMO_STAGES.has(p.stage)) {
    resultado = 'demo o más';
  } else if (cache[clave]) {
    resultado = cache[clave];
  } else {
    const r = await respondioDeVerdad(despues, { juez });
    if (r.real === true) resultado = 'respondió una persona';
    else if (r.real === null) resultado = 'sin confirmar';
    else resultado = despues.some((m) => m.direction === 'INBOUND') ? 'solo automático' : 'no respondió';
    if (resultado !== 'sin confirmar') cache[clave] = resultado;
  }
  const tags = Array.isArray(p.tags) ? p.tags : [];
  const ab = tags.find((x) => /^ab-/.test(x));
  return {
    id: p.id,
    negocio: p.businessName || '',
    tipo: p.businessType || 'sin dato',
    variante: ab ? ab.replace(/^ab-/, '') : 'sin versión A/B',
    mes: String(primero.sentAt || '').slice(0, 7) || 'sin fecha',
    mensaje: String(primero.body),
    resultado,
    ...rasgos(primero.body)
  };
}

const funciono = (r) => r.resultado === 'respondió una persona' || r.resultado === 'demo o más';

function porGrupo(filas, campo) {
  const g = {};
  for (const f of filas) {
    const k = f[campo];
    g[k] = g[k] || { enviados: 0, respondieron: 0, automatico: 0 };
    g[k].enviados++;
    if (funciono(f)) g[k].respondieron++;
    if (f.resultado === 'solo automático') g[k].automatico++;
  }
  return g;
}

/**
 * Cuentas de todo lo enviado. Solo cifras sacadas de las filas.
 * @param {Array<object>} filas  salida de analizarUno
 */
function estadisticas(filas) {
  const ok = filas.filter((f) => f.resultado !== 'sin confirmar');
  const cuenta = (r) => ok.filter((f) => f.resultado === r).length;
  return {
    total: ok.length,
    sinConfirmar: filas.length - ok.length,
    resultados: {
      'demo o más': cuenta('demo o más'),
      'respondió una persona': cuenta('respondió una persona'),
      'solo automático': cuenta('solo automático'),
      'no respondió': cuenta('no respondió')
    },
    por: {
      variante: porGrupo(ok, 'variante'),
      mes: porGrupo(ok, 'mes'),
      oferta: porGrupo(ok, 'oferta'),
      largo: porGrupo(ok, 'largo'),
      enlace: porGrupo(ok, 'enlace'),
      firma: porGrupo(ok, 'firma'),
      tipo: porGrupo(ok, 'tipo')
    },
    // Los mensajes que sí funcionaron (los más recientes primero): la guía del plan.
    ejemplos: ok.filter(funciono).sort((a, b) => b.mes.localeCompare(a.mes)).slice(0, MAX_EJEMPLOS)
      .map((f) => ({ negocio: f.negocio, tipo: f.tipo, mes: f.mes, mensaje: f.mensaje, resultado: f.resultado })),
    ejemplosQueNo: ok.filter((f) => !funciono(f)).sort((a, b) => b.mes.localeCompare(a.mes)).slice(0, MAX_EJEMPLOS)
      .map((f) => ({ negocio: f.negocio, mes: f.mes, mensaje: f.mensaje, resultado: f.resultado }))
  };
}

function pct(a, b) {
  return b ? `${Math.round((a / b) * 100)} %` : '—';
}

function lineasGrupo(titulo, g, max = 6) {
  const filas = Object.entries(g).sort((a, b) => b[1].enviados - a[1].enviados).slice(0, max);
  if (!filas.length) return [];
  return [`${titulo}:`, ...filas.map(([k, v]) => `  • ${k}: ${v.respondieron}/${v.enviados} respondieron (${pct(v.respondieron, v.enviados)})${v.automatico ? `, ${v.automatico} solo automático` : ''}`)];
}

function corto(t, n = 220) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Reporte para Telegram (Jarvis). */
function formatReporte(est, { lectura } = {}) {
  if (!est.total) return '📊 Ventas por WhatsApp: todavía no hay conversaciones con un primer mensaje nuestro para analizar.';
  const r = est.resultados;
  const ok = r['demo o más'] + r['respondió una persona'];
  const lineas = [
    `📊 Qué mensajes de ventas funcionan — ${est.total} negocios a los que les escribimos`,
    `Respondió una persona: ${ok} (${pct(ok, est.total)}), de ellos ${r['demo o más']} llegaron a demo o más.`,
    `Solo su saludo automático: ${r['solo automático']} · Nunca respondieron: ${r['no respondió']}.`
  ];
  if (est.sinConfirmar) lineas.push(`Sin confirmar (no había IA para leer la respuesta): ${est.sinConfirmar}.`);
  lineas.push('');
  lineas.push(...lineasGrupo('Por mes del primer mensaje', est.por.mes));
  lineas.push(...lineasGrupo('Por versión A/B', est.por.variante));
  lineas.push(...lineasGrupo('Con o sin oferta', est.por.oferta));
  lineas.push(...lineasGrupo('Largo del mensaje', est.por.largo));
  lineas.push(...lineasGrupo('Con o sin enlace', est.por.enlace));
  lineas.push(...lineasGrupo('Firma', est.por.firma));
  lineas.push(...lineasGrupo('Tipo de negocio', est.por.tipo, 5));
  if (est.ejemplos.length) {
    lineas.push('', '✅ Mensajes que SÍ recibieron respuesta (el plan se guía por estos):');
    est.ejemplos.forEach((e, i) => lineas.push(`${i + 1}. ${e.negocio} (${e.mes}): «${corto(e.mensaje)}»`));
  } else {
    lineas.push('', '⚠️ Ningún primer mensaje ha recibido respuesta de una persona todavía: no hay un ejemplo que copiar.');
  }
  if (lectura) lineas.push('', `🧠 Lo que veo (escrito por la IA a partir de estas cifras): ${lectura}`);
  return lineas.join('\n');
}

/** Lectura en palabras de la IA: solo puede usar las cifras y los textos de aquí, sin inventar números nuevos. */
async function lecturaIa(est, writer) {
  if (!writer || !est.total) return '';
  const prompt = [
    'Eres analista de ventas. Con SOLO estas cifras y estos mensajes reales, explica en 3 frases cortas, en español de Colombia y fácil de entender, por qué unos primeros mensajes de WhatsApp reciben respuesta y otros no, y qué cambiar en el próximo mensaje.',
    'REGLAS: no inventes cifras ni porcentajes que no estén aquí; si hay muy pocos datos, dilo; no propongas precios ni ofertas.',
    JSON.stringify({ resultados: est.resultados, por: est.por, funcionaron: est.ejemplos, noFuncionaron: est.ejemplosQueNo })
  ].join('\n');
  try {
    return String(await writer(prompt) || '').trim().replace(/\s+/g, ' ').slice(0, 700);
  } catch (_) {
    return '';
  }
}

/**
 * Lo que el plan de la mañana usa para escribir los mensajes nuevos.
 * @returns {{ fecha: string, ejemplos: Array, noFuncionaron: Array, resumen: string }}
 */
function aprendizajeParaPlan(est, fecha, lectura = '') {
  return {
    fecha,
    ejemplos: est.ejemplos.map((e) => ({ tipo: e.tipo, mensaje: e.mensaje })),
    noFuncionaron: est.ejemplosQueNo.map((e) => ({ mensaje: e.mensaje, resultado: e.resultado })),
    resumen: lectura
  };
}

function archivo(nombre, dir = path.join(__dirname, '..', 'data')) {
  const f = path.join(dir, nombre);
  return {
    load() { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } },
    save(d) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1)); return f; }
  };
}
const aprendizajeStore = (dir) => archivo('ventas_aprendizaje.json', dir);
const cacheStore = (dir) => archivo('ventas_resultados_cache.json', dir);

/**
 * Corre todo: lee el CRM, analiza, guarda el aprendizaje para el plan y devuelve el reporte.
 * @param {{ listProspects: Function, listMessages: Function }} client
 * @param {{ today: string, juez?: Function, writer?: Function, store?: object, cache?: object }} opts
 */
async function analizarVentas(client, opts) {
  const res = await client.listProspects();
  if (!res || !res.success) return { success: false, error: (res && res.error) || 'no pude leer los prospectos' };
  const cache = opts.cache || cacheStore();
  const memo = cache.load() || {};
  const filas = [];
  for (const p of res.data || []) {
    if (!p || (p.lastOutreachSentAt == null && p.stage === 'POR_CONTACTAR')) continue;
    let mensajes = [];
    try {
      const h = await client.listMessages(p.id);
      mensajes = h && h.success && Array.isArray(h.data) ? h.data : [];
    } catch (_) { mensajes = []; }
    const fila = await analizarUno(p, mensajes, { juez: opts.juez, cache: memo });
    if (fila) filas.push(fila);
  }
  cache.save(memo);
  const est = estadisticas(filas);
  const lectura = await lecturaIa(est, opts.writer);
  const store = opts.store || aprendizajeStore();
  store.save(aprendizajeParaPlan(est, opts.today, lectura));
  return { success: true, data: formatReporte(est, { lectura }), estadisticas: est };
}

module.exports = {
  analizarUno, estadisticas, formatReporte, lecturaIa, aprendizajeParaPlan, analizarVentas, rasgos,
  aprendizajeStore, cacheStore, DEMO_STAGES
};
