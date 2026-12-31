/**
 * Escogedor de reels del día (30 dic 2026, ADR-067). Johan: "valides los videos que están saliendo... validas
 * tendencias, mira los últimos videos... este pegó hoy duro, saquemos este. O si hay de los que están de antes, pues lo
 * sacamos antes. Recuerda que vamos a sacar 3."
 *
 * En fácil: cada mañana, antes del primer reel (9 a. m.), este agente mira tres cosas y escoge los 3 reels de prueba del día:
 *   1. El kit (docs/marca/kit-de-videos.md): pasa cada reel listo por el juez ciego; el que rompe una regla no sale.
 *   2. Lo que está pegando: los virales del nicho que el buscador guardó en la base estos días (social.viral_video) y
 *      el banco de ganchos validados (social.hook_bank). Si hoy ganan los ganchos de pregunta, sube el reel que abre
 *      con pregunta; si los virales hablan de "visto" o "cancelación", sube el reel de esa escena.
 *   3. Tus propios números: las vistas de tus reels por formato (tiza, 3D, Lion), las del kit y las de los reels que la
 *      agenda ya subió. El formato que más te rinde suma.
 * Escoge entre todos los reels listos, los de la agenda y los "de antes" que siguen en la bandeja, y nunca pone dos del
 * mismo gancho el mismo día (Instagram los toma como repetidos). El mejor sale a las 9 a. m.
 *
 * Técnico: un *ranking* con puntaje ponderado (*weighted scoring*): 45 % kit, 35 % tendencia, 20 % formato; si falta
 * una señal, su peso se reparte entre las otras. La tendencia usa la mediana del score atípico por tipo de gancho
 * (ganchos.tipoDe) y la coincidencia de palabras clave con los virales más fuertes. Todo por reglas: no gasta IA ni
 * tokens. Solo lee la base y, si hay token de Meta, pregunta las vistas de tus reels (gratis).
 * Truco para recordarlo: "el DJ de la mañana": no hace canciones nuevas, mira qué está sonando y escoge las 3 de tu
 * lista que más se parecen.
 *
 * Modos (SELECTOR_REELS): 'avisar' (por defecto) solo manda la recomendación a Jarvis y no toca la agenda; 'aplicar'
 * escribe data/programados/seleccion/AAAA-MM-DD.json y el publicador (reelsProgramados.js) usa esa lista ese día en vez
 * de la del plan; 'apagado' no hace nada. Una selección por día: si ya existe, no se rehace (salvo --rehacer).
 */
const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('./queue');
const { diaBogota, leerEstado } = require('./carruseles');
const ganchos = require('../social/ganchos');
const { median } = require('../social/analytics');
const { calificar, anonimizar } = require('../video/juezCiego');

const RAIZ = path.join(__dirname, '..', '..');
// 9 a. m., 1 p. m. y 7 p. m. Johan movió el de las 7 a. m. a las 9 a. m. (30 dic 2026): su público en línea, según la
// API de Instagram, es parejo de 9 a. m. a 6 p. m. y más bajo a las 7 a. m.
const HORAS = ['09:00', '13:00', '19:00'];
const PESOS = { kit: 0.45, tendencia: 0.35, formato: 0.2 };
const MODOS = ['avisar', 'aplicar', 'apagado'];
const DIA_MS = 86400000;
// Los virales "de hoy": los de los últimos 3 días. Si hay muy pocos, se amplía a 14 (y se avisa).
const DIAS_TENDENCIA = 3;
const DIAS_RESPALDO = 14;
const MIN_VIRALES = 5;
const TOP_PALABRAS = 15;
// Las vistas de un reel propio se cuentan después de 24 h (antes todavía está subiendo).
const HORAS_PARA_MEDIR = 24;
// Un formato sin ningún reel medido (por ejemplo el 3D) queda en la mitad: ni premio ni castigo hasta tener números.
const FORMATO_SIN_DATOS = 0.5;

// Vistas de los reels de prueba de la captura del 29 dic (kit de videos), por formato. Son la base mientras la agenda
// junta números propios. Fuente: docs/marca/kit-de-videos.md, tabla "Lo que no se vuelve a hacer".
const SEMILLA_FORMATOS = {
  tiza: [380],
  lion: [163, 111, 58, 8],
  otro: [218, 9, 6]
};

const PALABRAS_VACIAS = new Set(('para como esta este esto estos estas pero porque cuando donde desde hasta sobre entre '
  + 'tiene tienes tener hace hacer haces solo cada todo todos todas otra otro otros mismo misma mucho muchos nada algo '
  + 'aqui alli eres somos sera that this with your what from have just like more about video videos shorts short reel '
  + 'reels viral tips truco trucos sigue siguenos comenta citas guarda guardalo mandaselo socia salondebelleza barberia '
  + 'manicurista pilates agendadecitas emprendimiento colombia').split(' '));

function rutas(env = process.env) {
  return {
    estado: env.PROGRAMADOS_ESTADO || path.join(RAIZ, 'data', 'programados', 'estado.json'),
    seleccion: env.PROGRAMADOS_SELECCION_DIR || path.join(RAIZ, 'data', 'programados', 'seleccion'),
    yaPublicados: env.PROGRAMADOS_YA_PUBLICADOS || path.join(RAIZ, 'contenido', 'programados', 'ya-publicados.json'),
    contenido: env.SELECTOR_CONTENIDO_DIR || path.join(RAIZ, 'contenido'),
    vozHechos: env.VOZ_HECHOS_FILE || path.join(RAIZ, 'data', 'voz', 'hechos.json'),
    plan: env.PROGRAMADOS_PLAN || path.join(RAIZ, 'contenido', 'programados', 'plan.json')
  };
}

function modoDe(env = process.env) {
  const m = String(env.SELECTOR_REELS || 'avisar').trim().toLowerCase();
  return MODOS.includes(m) ? m : 'avisar';
}

/** El nombre del reel sin extensión ni fecha adelante (2026-12-30_tiza-pausa.mp4 → tiza-pausa). */
function stemDe(archivo) {
  return String(archivo || '').replace(/\.[^.]+$/, '').replace(/^\d{4}-\d{2}-\d{2}_/, '');
}

/**
 * tiza, lion3d, lion, serie, dentro, bucle u otro, por el nombre del archivo.
 * serie-: capítulo de una serie ("Parte 1", "sígueme para la parte 2"; también vale -parte-2 en el nombre).
 * dentro-: "¿Qué pasa por dentro?" (estilo Viralis). bucle-: el bucle del agente caja por caja (estilo Fede Caballero).
 */
function formatoDe(video) {
  if (/^serie-|-parte-\d/.test(video)) return 'serie';
  if (/^dentro-/.test(video)) return 'dentro';
  if (/^bucle-/.test(video)) return 'bucle';
  if (/^tiza-/.test(video)) return 'tiza';
  if (/^lion3d-/.test(video)) return 'lion3d';
  if (/^lion-|lion$/.test(video)) return 'lion';
  return 'otro';
}

/** La "familia" del gancho: el mismo gancho en otro formato (tiza-en-visto y lion3d-en-visto) es la misma familia. */
function familiaDe(video) {
  return String(video).replace(/^(tiza|lion3d|lion|serie|dentro|bucle)-/, '');
}

function sinTildes(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Palabras clave de un texto: sin tildes, sin hashtags de relleno, de 4 letras o más, cortadas a 5 letras (raíz). */
function palabrasClave(texto) {
  const set = new Set();
  for (const p of sinTildes(texto).replace(/[@]\S+/g, ' ').split(/[^a-z0-9ñ]+/)) {
    if (p.length < 4 || PALABRAS_VACIAS.has(p) || /^\d+$/.test(p)) continue;
    set.add(p.slice(0, 5));
  }
  return set;
}

function leer(fs, archivo) {
  try { return fs.readFileSync(archivo, 'utf8').trim(); } catch (_) { return ''; }
}

/** El guion con voz del reel (.voz.json): texto completo y duración. null si no está. */
function leerGuion(video, { fs = nodeFs, contenido }) {
  for (const carpeta of ['voz', 'proximos', 'programados']) {
    const crudo = leer(fs, path.join(contenido, carpeta, `${video}.voz.json`));
    if (!crudo) continue;
    try {
      const lineas = JSON.parse(crudo).filter((l) => l && l.voz);
      const fin = Math.max(0, ...lineas.map((l) => Number(l.fin) || 0));
      return { texto: lineas.map((l) => l.voz).join(' '), duracionS: fin > 0 ? fin : null };
    } catch (_) {
      return null;
    }
  }
  return null;
}

/**
 * Los reels que ya salieron (no se repiten): los que la agenda subió, los que pasaron a "publicados" en la bandeja y
 * los que Johan subió a mano (contenido/programados/ya-publicados.json).
 */
function publicadosConocidos({ estado = {}, d, fs = nodeFs, archivoYa }) {
  const set = new Set();
  for (const [k, e] of Object.entries(estado)) {
    if (k.startsWith('_') || !e || !e.publicado) continue;
    set.add(k.split(' ').pop());
  }
  try {
    for (const f of fs.readdirSync(d.done)) if (/\.(mp4|mov)$/i.test(f)) set.add(stemDe(f));
  } catch (_) { /* sin carpeta de publicados todavía */ }
  try {
    for (const v of JSON.parse(leer(fs, archivoYa) || '{}').videos || []) set.add(String(v));
  } catch (_) { /* archivo dañado: se ignora, la bandeja y la agenda siguen contando */ }
  return set;
}

/**
 * Reels que se pueden escoger. `listo`: ya está en la bandeja de /publicar con la voz de Lion y su .prueba (sale a su
 * hora). Los de contenido/voz que todavía esperan la voz entran como respaldo (`listo: false`).
 * No entran: los del salón (.lote), el video del día (.job), los que no son reel de prueba y los que ya salieron
 * (también los que ya tienen Instagram en su .hecho).
 */
function candidatos({ d, fs = nodeFs, contenido, publicados = new Set(), vozHechos = {} }) {
  const lista = [];
  const vistos = new Set();
  for (const it of queue.list(d)) {
    const video = stemDe(it.archivo);
    if (it.tipo !== 'video' || !it.prueba || it.lote || it.jobId || (it.hecho && it.hecho.instagram) || publicados.has(video) || vistos.has(video)) continue;
    vistos.add(video);
    lista.push({ video, listo: true, gancho: it.gancho || it.texto.split('\n')[0] || '', post: it.texto });
  }
  const filaVoz = path.join(contenido, 'voz');
  let archivos = [];
  try { archivos = fs.readdirSync(filaVoz); } catch (_) { /* sin fila de voz */ }
  for (const f of archivos) {
    if (!/\.mp4$/i.test(f)) continue;
    const video = stemDe(f);
    // Ya tiene voz (está en hechos) pero no está en la bandeja: salió o se descartó. No se toma.
    if (vistos.has(video) || publicados.has(video) || vozHechos[f]) continue;
    const prueba = leer(fs, path.join(filaVoz, `${video}.prueba`));
    if (!queue.GRADUACIONES.includes(prueba.toUpperCase())) continue;
    vistos.add(video);
    const post = leer(fs, path.join(filaVoz, `${video}.txt`));
    lista.push({ video, listo: false, gancho: leer(fs, path.join(filaVoz, `${video}.gancho`)) || post.split('\n')[0] || '', post });
  }
  return lista;
}

/**
 * Qué está pegando, sacado de los virales guardados (ya normalizados como en estudioVirales: { score, texto, ... }) y
 * de los ganchos validados. Devuelve la mediana del score por tipo de gancho y el peso de cada palabra clave.
 */
function senalTendencia(virales = [], validados = []) {
  const conScore = virales.filter((v) => typeof v.score === 'number' && v.score > 0);
  const porTipo = new Map();
  const sumar = (tipo, score) => {
    if (!porTipo.has(tipo)) porTipo.set(tipo, []);
    porTipo.get(tipo).push(score);
  };
  for (const v of conScore) if (v.texto) sumar(ganchos.tipoDe(v.texto).tipo, v.score);
  for (const g of validados) if (g && g.tipo && typeof g.score === 'number') sumar(g.tipo, g.score);
  const tipos = {};
  for (const [tipo, scores] of porTipo) tipos[tipo] = { mediana: median(scores), videos: scores.length };
  const palabras = new Map();
  for (const v of [...conScore].sort((a, b) => b.score - a.score).slice(0, TOP_PALABRAS)) {
    for (const p of palabrasClave(`${v.texto || ''} ${v.caption || ''} ${v.tema || ''}`)) palabras.set(p, (palabras.get(p) || 0) + v.score);
  }
  const ranking = Object.entries(tipos).filter(([, t]) => t.videos >= 2).sort((a, b) => b[1].mediana - a[1].mediana);
  return { tipos, palabras, total: conScore.length + validados.length, mejorTipo: ranking.length ? { tipo: ranking[0][0], ...ranking[0][1] } : null };
}

/** Mediana de vistas por formato: la semilla del kit más los reels propios que ya se midieron. */
function vistasPorFormato(medidos = []) {
  const grupos = {};
  for (const [f, vistas] of Object.entries(SEMILLA_FORMATOS)) grupos[f] = [...vistas];
  for (const m of medidos) {
    if (!m || typeof m.views !== 'number') continue;
    const f = formatoDe(m.video);
    (grupos[f] = grupos[f] || []).push(m.views);
  }
  const out = {};
  for (const [f, vistas] of Object.entries(grupos)) if (vistas.length) out[f] = { mediana: median(vistas), reels: vistas.length };
  return out;
}

const DESCRIPCION_TIPO = { pov: 'POV', error_comun: 'error común', secreto: 'secreto o truco', lista: 'lista con número', antes_despues: 'antes y después', historia: 'historia personal', pregunta: 'pregunta directa', como_hacer: 'cómo hacer', otro: 'frase directa' };

/**
 * Puntaje de cada candidato (0 a 100) con sus razones. Los que el juez del kit descalifica quedan fuera con el motivo.
 * Puro: no toca la base ni archivos.
 */
function puntuar(lista, { senal = null, formatos = {}, guiones = {} } = {}) {
  const maxTipo = senal ? Math.max(0, ...Object.values(senal.tipos).map((t) => t.mediana || 0)) : 0;
  const maxFormato = Math.max(0, ...Object.values(formatos).map((f) => f.mediana || 0));
  const filas = lista.map((c) => {
    const guion = guiones[c.video] || null;
    const kit = calificar(anonimizar({ titular: c.gancho, texto: guion ? guion.texto : c.post, duracionS: guion && guion.duracionS }, 'A'));
    const tipo = ganchos.tipoDe(c.gancho).tipo;
    const claves = palabrasClave(`${c.gancho} ${c.post}`);
    let palabrasRaw = 0;
    const coinciden = [];
    if (senal) for (const p of claves) if (senal.palabras.has(p)) { palabrasRaw += senal.palabras.get(p); coinciden.push(p); }
    const formato = formatoDe(c.video);
    return { ...c, tipo, formato, kit, palabrasRaw, coinciden, tipoN: maxTipo && senal.tipos[tipo] ? senal.tipos[tipo].mediana / maxTipo : 0, formatoN: !maxFormato ? null : (formatos[formato] ? formatos[formato].mediana / maxFormato : FORMATO_SIN_DATOS) };
  });
  const maxPalabras = Math.max(0, ...filas.map((f) => f.palabrasRaw));
  const haySenal = Boolean(senal && senal.total > 0);
  return filas.map((f) => {
    const partes = { kit: f.kit.puntaje / 100 };
    if (haySenal) partes.tendencia = 0.6 * f.tipoN + 0.4 * (maxPalabras ? f.palabrasRaw / maxPalabras : 0);
    if (f.formatoN !== null) partes.formato = f.formatoN;
    const pesoTotal = Object.keys(partes).reduce((s, k) => s + PESOS[k], 0);
    const total = Math.round((Object.entries(partes).reduce((s, [k, v]) => s + PESOS[k] * v, 0) / pesoTotal) * 100);
    const porque = [];
    if (haySenal && f.tipoN >= 0.75) porque.push(`abre con ${DESCRIPCION_TIPO[f.tipo] || f.tipo}, el gancho que más rinde en los virales de estos días`);
    if (haySenal && f.coinciden.length && maxPalabras && f.palabrasRaw / maxPalabras >= 0.5) porque.push('habla de lo mismo que los virales más fuertes');
    if (f.formatoN === 1) porque.push(`formato ${f.formato}, tu mejor formato hasta ahora`);
    if (f.kit.puntaje >= 85) porque.push(`cumple el kit (${f.kit.puntaje}/100)`);
    return { ...f, partes, total, porque, fuera: f.kit.descalificada ? f.kit.motivos.join(', ') : null };
  }).sort((a, b) => (Boolean(a.fuera) - Boolean(b.fuera)) || (b.listo - a.listo) || (b.total - a.total) || a.video.localeCompare(b.video));
}

/**
 * Los 3 del día: primero los listos (con voz), y solo si faltan, los que esperan voz. Nunca dos de la misma familia.
 * Dentro de lo escogido, el de más puntaje va a la primera hora.
 */
function escogerDelDia(puntuados, horas = HORAS) {
  const escogidos = [];
  const familias = new Set();
  for (const c of puntuados) {
    if (escogidos.length >= horas.length) break;
    if (c.fuera || familias.has(familiaDe(c.video))) continue;
    familias.add(familiaDe(c.video));
    escogidos.push(c);
  }
  return escogidos.sort((a, b) => (b.listo - a.listo) || (b.total - a.total)).map((c, i) => ({ ...c, hora: horas[i] }));
}

function hora12(h) {
  const [hh, mm] = h.split(':').map(Number);
  const sufijo = hh < 12 ? 'a. m.' : 'p. m.';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${sufijo}`;
}

function textoSeleccion({ dia, modo, escogidos, senal, puntuados, avisos = [], respaldoDias = null, totalHoras = HORAS.length }) {
  const lineas = [`🎯 Reels de prueba de hoy (${dia}), escogidos por lo que está pegando:`];
  if (!escogidos.length) lineas.push('No hay reels listos para escoger hoy. Hay que mandar más a la fila de voz.');
  for (const c of escogidos) {
    const razon = c.porque.length ? `: ${c.porque.join('; ')}` : '';
    lineas.push(`${hora12(c.hora)} «${c.gancho}» (${c.video}), ${c.total}/100${razon}${c.listo ? '' : '. Todavía espera la voz de Lion'}.`);
  }
  if (escogidos.length && escogidos.length < totalHoras) lineas.push(`Solo encontré ${escogidos.length} sin repetir gancho el mismo día.`);
  if (senal && senal.mejorTipo) {
    lineas.push(`Lo que pega${respaldoDias ? ` (últimos ${respaldoDias} días)` : ''}: ganchos de ${DESCRIPCION_TIPO[senal.mejorTipo.tipo] || senal.mejorTipo.tipo}, ${String(Math.round(senal.mejorTipo.mediana * 10) / 10).replace('.', ',')}× lo normal de su creador en ${senal.mejorTipo.videos} virales.`);
  } else if (senal && !senal.total) {
    lineas.push('No había virales nuevos guardados: escogí con el kit y con tus números.');
  }
  const fuera = puntuados.filter((c) => c.fuera);
  if (fuera.length) lineas.push(`Fuera por el kit: ${fuera.map((c) => `${c.video} (${c.fuera})`).join('; ')}.`);
  const quedan = puntuados.filter((c) => !c.fuera && !escogidos.some((e) => e.video === c.video)).length;
  lineas.push(`Quedan ${quedan} para los próximos días.`);
  lineas.push(...avisos);
  if (modo === 'avisar') lineas.push('Es solo una recomendación: la agenda no cambió (SELECTOR_REELS=avisar).');
  return lineas.join('\n');
}

const SQL_VIRALES = `
SELECT platform, author_handle, caption, permalink, published_at, duration_s, views, score, explicacion
  FROM social.viral_video
 WHERE tenant_id = $1 AND last_seen >= $2 AND score IS NOT NULL
 ORDER BY score DESC
 LIMIT 200`;

/** Lee los virales recientes de la base (3 días; si hay muy pocos, 14) y los ganchos validados. Nunca llama a una red. */
async function leerTendencia({ db, tenantId, ahora, requireProduct }) {
  const license = await requireProduct(tenantId, 'SOCIAL');
  if (!license.success) return { error: license.error || 'sin licencia SOCIAL' };
  const { normalizar } = require('../social/estudioVirales');
  const desde = (dias) => new Date(ahora.getTime() - dias * DIA_MS).toISOString();
  let filas = await db.query(SQL_VIRALES, [tenantId, desde(DIAS_TENDENCIA)]);
  let respaldoDias = null;
  if (filas.length < MIN_VIRALES) {
    filas = await db.query(SQL_VIRALES, [tenantId, desde(DIAS_RESPALDO)]);
    respaldoDias = DIAS_RESPALDO;
  }
  const virales = filas.map((f) => ({ ...normalizar(f), caption: f.caption || '' }));
  const validados = await ganchos.ganchosValidados(db, tenantId, { dias: DIAS_RESPALDO, ahora });
  return { virales, validados, respaldoDias };
}

/** Vistas de los reels que la agenda ya subió hace más de 24 h (Meta, gratis). Si no hay token, devuelve []. */
async function medirPropios({ estado, ahora, metricasReel, env }) {
  const medidos = [];
  for (const [k, e] of Object.entries(estado)) {
    if (k.startsWith('_') || !e || !e.publicado || e.publicado === 'ok') continue;
    const [dia, hora, video] = k.split(' ');
    const cuando = new Date(`${dia}T${hora}:00-05:00`).getTime();
    if (!Number.isFinite(cuando) || ahora.getTime() - cuando < HORAS_PARA_MEDIR * 3600000) continue;
    const m = await metricasReel(e.publicado, { env });
    if (typeof m.views === 'number') medidos.push({ video, views: m.views });
  }
  return medidos;
}

/**
 * Una corrida del escogedor. Devuelve { success, texto, avisar, escogidos, archivo }.
 * Las dependencias (base, licencia, métricas, reloj, fs) se inyectan para probar sin red ni base.
 */
async function seleccionar({
  env = process.env, fs = nodeFs, ahora = () => new Date(), d = queue.dirs(env.PUBLICAR_DIR || undefined),
  tenantId = env.SOCIAL_TENANT_ID, db = null, requireProduct = null, metricasReel = null, simular = false, rehacer = false
} = {}) {
  const modo = modoDe(env);
  if (modo === 'apagado') return { success: true, texto: 'El escogedor de reels está apagado (SELECTOR_REELS=apagado).', avisar: false, escogidos: [] };
  const r = rutas(env);
  const ya = ahora();
  const dia = diaBogota(ya);
  const archivo = path.join(r.seleccion, `${dia}.json`);
  if (fs.existsSync(archivo) && !rehacer) {
    return { success: true, texto: `Ya escogí los reels de hoy (${dia}). Para volver a escoger: --rehacer.`, avisar: false, escogidos: [], archivo };
  }
  const estado = leerEstado(r.estado, fs);
  const publicados = publicadosConocidos({ estado, d, fs, archivoYa: r.yaPublicados });
  let vozHechos = {};
  try { vozHechos = JSON.parse(leer(fs, r.vozHechos) || '{}'); } catch (_) { /* registro dañado: se ignora */ }
  const fijos = fijosDelDia(r.plan, dia, fs);
  const lista = candidatos({ d, fs, contenido: r.contenido, publicados, vozHechos })
    .filter((c) => !fijos.some((f) => f.video === c.video || familiaDe(f.video) === familiaDe(c.video)));
  const guiones = {};
  for (const c of lista) guiones[c.video] = leerGuion(c.video, { fs, contenido: r.contenido });

  const avisos = [];
  let senal = null;
  let respaldoDias = null;
  if (tenantId && db) {
    try {
      const t = await leerTendencia({ db, tenantId, ahora: ya, requireProduct: requireProduct || require('../licenseService').requireProduct });
      if (t.error) avisos.push(`⚠️ No pude leer los virales (${t.error}).`);
      else { senal = senalTendencia(t.virales, t.validados); respaldoDias = t.respaldoDias; }
    } catch (error) {
      avisos.push(`⚠️ No pude leer los virales: ${error.message}`);
    }
  } else {
    avisos.push('⚠️ Sin base o sin SOCIAL_TENANT_ID: escogí sin mirar los virales.');
  }
  let medidos = [];
  try {
    medidos = await medirPropios({ estado, ahora: ya, metricasReel: metricasReel || require('../salon/metricas').metricasReel, env });
  } catch (error) {
    avisos.push(`⚠️ No pude medir tus reels: ${error.message}`);
  }
  const puntuados = puntuar(lista, { senal, formatos: vistasPorFormato(medidos), guiones });
  const escogidos = escogerDelDia(puntuados, HORAS.filter((h) => !fijos.some((f) => f.hora === h)));
  if (fijos.length) avisos.unshift(`📌 Fijo por pedido tuyo: ${fijos.map((f) => `${f.video} a las ${hora12(f.hora)}`).join(', ')}.`);
  const texto = textoSeleccion({ dia, modo, escogidos, senal, puntuados, avisos, respaldoDias, totalHoras: HORAS.length - fijos.length });
  if (modo === 'aplicar' && !simular && escogidos.length) {
    fs.mkdirSync(r.seleccion, { recursive: true });
    const cuerpo = {
      dia,
      hecho: ya.toISOString(),
      reels: escogidos.map((c) => ({ video: c.video, dia, hora: c.hora, puntaje: c.total, porque: c.porque }))
    };
    fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(cuerpo, null, 2));
    fs.renameSync(`${archivo}.tmp`, archivo);
  }
  return { success: true, texto, avisar: true, escogidos, puntuados, archivo: modo === 'aplicar' && !simular ? archivo : null };
}

/** Las filas fijas del plan para un día (`"fijo": true`): Johan las pidió a esa hora, el escogedor no las toca. */
function fijosDelDia(archivo, dia, fs = nodeFs) {
  try {
    return (JSON.parse(leer(fs, archivo) || '{}').reels || []).filter((r) => r && r.fijo === true && r.dia === dia && r.video && r.hora);
  } catch (_) {
    return [];
  }
}

/** Las selecciones guardadas (una por día) como filas de agenda { video, dia, hora }. */
function leerSelecciones(dir, fs = nodeFs) {
  const porDia = {};
  let archivos = [];
  try { archivos = fs.readdirSync(dir); } catch (_) { return porDia; }
  for (const f of archivos) {
    const m = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
    if (!m) continue;
    try {
      const cuerpo = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      porDia[m[1]] = (cuerpo.reels || []).map((x) => ({ video: x.video, dia: m[1], hora: x.hora }));
    } catch (_) { /* una selección dañada no cuenta: ese día manda el plan */ }
  }
  return porDia;
}

module.exports = {
  seleccionar, candidatos, puntuar, escogerDelDia, senalTendencia, vistasPorFormato, publicadosConocidos, leerGuion,
  leerSelecciones, fijosDelDia, palabrasClave, formatoDe, familiaDe, stemDe, modoDe, textoSeleccion, medirPropios, leerTendencia,
  rutas, HORAS, PESOS
};
