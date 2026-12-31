const { formatoDe } = require('../publisher/selectorReels');

/**
 * Qué formato de reel pega más, con probabilidad (ADR-072, 31 dic 2026).
 *
 * En fácil: cada día salen 3 reels de prueba: 2 del formato que mejor va (el "firme") y 1 de un formato nuevo. Cuando
 * un reel cumple 2 días, se mide. Con eso calculamos, en porcentaje, qué tan probable es que el formato nuevo le gane
 * al firme. Si pasa de 90 %, gana y se vuelve el firme. Si baja de 20 %, no sirve y se prueba otro. En el medio, se
 * sigue probando (máximo 5 reels; si después de 5 sigue en el medio, es empate y se queda el firme).
 *
 * Técnico: comparación bayesiana aproximada de dos medias sobre el logaritmo de las vistas (las vistas crecen por
 * multiplicación, así que se comparan en escala logarítmica), con la dispersión sacada de los propios datos (desviación
 * estándar agrupada) y una normal para la probabilidad: P(nuevo > firme) = Φ(diferencia / error estándar). Es una
 * prueba A/B secuencial con reglas de parada fijadas antes de mirar los datos.
 *
 * Para recordarlo: "2 de lo seguro y 1 de lo nuevo; 90 gana, 20 sale".
 */

const HORAS_PARA_MEDIR = 48;
const MIN_REELS = 3;
const MAX_REELS = 5;
const UMBRAL_GANA = 0.9;
const UMBRAL_SALE = 0.2;
const SD_POR_DEFECTO = 0.6;
const SD_MIN = 0.3;
const SD_MAX = 1.2;

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mediana(lista) {
  const v = lista.filter((x) => x !== null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

function promedio(lista) {
  return lista.reduce((a, b) => a + b, 0) / lista.length;
}

/** Función de distribución de la normal estándar (aproximación de Abramowitz y Stegun, error < 1e-7). */
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

function logs(vistas) {
  return vistas.map(num).filter((v) => v !== null && v >= 0).map((v) => Math.log1p(v));
}

/**
 * Dispersión de las vistas (en logaritmo) dentro de cada formato, agrupada. Sin al menos 2 reels en algún formato,
 * la de por defecto. Se limita a un rango razonable para que 2 reels parecidos no den una seguridad falsa.
 */
function dispersion(grupos = []) {
  let suma = 0;
  let gl = 0;
  for (const g of grupos) {
    const l = logs(g);
    if (l.length < 2) continue;
    const m = promedio(l);
    suma += l.reduce((a, x) => a + (x - m) ** 2, 0);
    gl += l.length - 1;
  }
  if (!gl) return SD_POR_DEFECTO;
  return Math.min(SD_MAX, Math.max(SD_MIN, Math.sqrt(suma / gl)));
}

/** Probabilidad de que el grupo b tenga más vistas que el a (0 a 1). null si a alguno le faltan datos. */
function probGanar(a, b, { sd = SD_POR_DEFECTO } = {}) {
  const la = logs(a);
  const lb = logs(b);
  if (!la.length || !lb.length) return null;
  const error = sd * Math.sqrt(1 / la.length + 1 / lb.length);
  return normalCdf((promedio(lb) - promedio(la)) / error);
}

function horasDesde(fecha, ahora) {
  const t = new Date(fecha).getTime();
  return Number.isFinite(t) ? (ahora - t) / 3600000 : null;
}

/**
 * Agrupa los reels medidos por formato y dice cuál es el firme y cómo va cada uno contra él.
 * reels: [{ video, views, skipRate, publicadoEn, formato? }]. Solo cuentan los que ya cumplieron `horas`.
 * Devuelve { firme, formatos: [{ formato, n, vistas, salto, prob, veredicto, faltan }], sd, enEspera }.
 */
function compararFormatos(reels = [], { ahora = Date.now(), horas = HORAS_PARA_MEDIR } = {}) {
  const grupos = new Map();
  let enEspera = 0;
  for (const r of reels) {
    const h = horasDesde(r.publicadoEn, ahora);
    if (h !== null && h < horas) { enEspera += 1; continue; }
    if (num(r.views) === null) continue;
    const f = r.formato || formatoDe(String(r.video || ''));
    if (!grupos.has(f)) grupos.set(f, []);
    grupos.get(f).push(r);
  }
  const lista = [...grupos.entries()].map(([formato, rs]) => ({
    formato,
    n: rs.length,
    vistas: mediana(rs.map((r) => num(r.views))),
    salto: mediana(rs.map((r) => num(r.skipRate))),
    reels: rs
  }));
  const sd = dispersion(lista.map((g) => g.reels.map((r) => r.views)));
  // El firme: el de más vistas entre los que tienen al menos MIN_REELS; si ninguno los tiene, el de más reels.
  const conDatos = lista.filter((g) => g.n >= MIN_REELS);
  const firme = (conDatos.length ? conDatos : lista).sort((a, b) => (b.vistas - a.vistas) || (b.n - a.n))[0] || null;
  for (const g of lista) {
    if (g === firme) { g.veredicto = 'firme'; g.prob = null; g.faltan = 0; continue; }
    g.prob = probGanar(firme.reels.map((r) => r.views), g.reels.map((r) => r.views), { sd });
    g.faltan = Math.max(0, MIN_REELS - g.n);
    if (g.faltan > 0) g.veredicto = 'probando';
    else if (g.prob >= UMBRAL_GANA) g.veredicto = 'gana';
    else if (g.prob <= UMBRAL_SALE) g.veredicto = 'no sirve';
    else if (g.n >= MAX_REELS) g.veredicto = 'empate';
    else g.veredicto = 'probando';
  }
  const formatos = lista.map(({ reels: _r, ...g }) => g).sort((a, b) => (a.veredicto === 'firme' ? -1 : b.veredicto === 'firme' ? 1 : (b.prob || 0) - (a.prob || 0)));
  return { firme: firme ? firme.formato : null, formatos, sd: Number(sd.toFixed(2)), enEspera };
}

/**
 * Las ideas nuevas en fila, de las que Johan escogió o le gustaron (kit de videos, 27 al 30 dic 2026). El "1 nuevo" del
 * día es la primera que todavía no tiene reels medidos. El prefijo va al comienzo del nombre del archivo del reel.
 */
const IDEAS_NUEVAS = [
  { formato: 'serie', prefijo: 'serie-', idea: 'un capítulo de la serie de Lion "IA para tu negocio de citas, paso a paso" o de "La profe y su agenda", con "sígueme para la parte 2" (E9)' },
  { formato: 'dentro', prefijo: 'dentro-', idea: '"Qué pasa dentro de tu WhatsApp cuando te escriben a las 11 de la noche", estilo Viralis (E10)' },
  { formato: 'bucle', prefijo: 'bucle-', idea: 'el bucle del agente caja por caja (te escriben, contesta, agenda, recuerda, llega, vuelve), estilo Fede Caballero (E11)' }
];

/** La primera idea nueva que todavía no se ha probado (sin reels medidos), o null si ya se probaron todas. */
function siguienteIdea(comp, ideas = IDEAS_NUEVAS) {
  const probados = new Set(((comp && comp.formatos) || []).map((f) => f.formato));
  return ideas.find((i) => !probados.has(i.formato)) || null;
}

/** Qué mandar mañana: 2 del firme (o del que ganó) y 1 del que sigue en prueba o la siguiente idea nueva. */
function planDeManana(comp) {
  if (!comp || !comp.firme) return 'Todavía no hay reels medidos: 3 de formatos distintos para empezar a comparar.';
  const gano = comp.formatos.find((f) => f.veredicto === 'gana');
  const firme = gano ? gano.formato : comp.firme;
  const probando = comp.formatos.find((f) => f.veredicto === 'probando' && f.formato !== firme);
  const idea = probando ? null : siguienteIdea(comp);
  const nuevo = probando
    ? `1 de ${probando.formato} (sigue en prueba${probando.faltan ? `, faltan ${probando.faltan} reels` : ''})`
    : idea ? `1 nuevo: ${idea.idea}; el archivo empieza con ${idea.prefijo}` : '1 de un formato nuevo';
  return `${gano ? `${gano.formato} le ganó a ${comp.firme} y pasa a ser el firme. ` : ''}Mañana: 2 de ${firme} y ${nuevo}.`;
}

function pct(p) {
  return `${Math.round(p * 100)} %`;
}

/** Líneas cortas para el informe. */
function lineasFormatos(comp) {
  if (!comp || !comp.formatos.length) return ['Formatos: todavía no hay reels de prueba de 2 días o más para comparar.'];
  const lineas = ['Formatos (reels de prueba con 2 días o más):'];
  for (const f of comp.formatos) {
    const base = `${f.formato}: ${f.n} reel${f.n === 1 ? '' : 's'}, mediana ${Math.round(f.vistas)} vistas${f.salto !== null ? `, se va el ${Math.round(f.salto * 100)} % en 3 s` : ''}`;
    if (f.veredicto === 'firme') { lineas.push(`• ${base}. Es el firme.`); continue; }
    const prob = f.prob === null ? '' : `; probabilidad de que le gane al firme: ${pct(f.prob)}`;
    const v = { gana: 'gana', 'no sirve': 'no sirve, se cambia por otro', empate: 'empate, se queda el firme', probando: f.faltan ? `sigue en prueba, faltan ${f.faltan}` : 'sigue en prueba' }[f.veredicto];
    lineas.push(`• ${base}${prob}. ${v[0].toUpperCase()}${v.slice(1)}.`);
  }
  if (comp.enEspera) lineas.push(`(${comp.enEspera} reel${comp.enEspera === 1 ? '' : 's'} todavía no cumple 2 días.)`);
  lineas.push(planDeManana(comp));
  return lineas;
}

module.exports = {
  HORAS_PARA_MEDIR, MIN_REELS, MAX_REELS, UMBRAL_GANA, UMBRAL_SALE, IDEAS_NUEVAS, normalCdf, dispersion, probGanar,
  compararFormatos, siguienteIdea, planDeManana, lineasFormatos, mediana
};
