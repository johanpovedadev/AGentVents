/**
 * Reels de prueba ganadores (30 dic 2026, ADR-070). Johan: "que los agentes guarden los mejores y los publiquen como
 * reel" y "que publiquen los mejores de reel de prueba a reel normal para no perder visitas". Después: "súmalo" a que
 * cada ganador dé ideas para videos nuevos.
 *
 * En fácil: cada noche este agente mira los reels de prueba que ya subió la agenda (o el ✅ de Jarvis), le pregunta a
 * Instagram cuántas vistas lleva cada uno y guarda en una lista de "ganadores" los que pasan la meta. Luego:
 *   1. Te avisa por Jarvis para que tú lo compartas con tus seguidores desde la app. Instagram NO deja hacer ese paso
 *      por la API (su documentación: con MANUAL "the trial reel can be manually graduated in the native app"). Al
 *      compartirlo desde la app, el reel conserva sus vistas: no se sube de nuevo.
 *   2. Si lo prendes, sube el mismo video maestro una sola vez a tus otras redes (TikTok borrador, Short de YouTube
 *      privado y, si la pones, Facebook). Solo los que cierran con CITAS: los que dicen GUÍA se avisan y no se suben.
 *   3. Si lo prendes, el video del día toma al ganador como semilla: hasta 3 videos nuevos con su mismo gancho y tema,
 *      que pasan por el juez ciego y el verificador de datos como todos (videoDelDia.js).
 *
 * Técnico: un *job* nocturno con estado en data/programados/ganadores.json. El ganador se decide con un *umbral*
 * (threshold) fijo y una ventana de medición: GANADORES_MIN_VISTAS (100) a partir de GANADORES_HORAS (48 h). El 100
 * sale de la captura del 30 dic: los que pegaron quedaron entre 113 y 221 vistas y los demás en 58 o menos, así que la
 * meta cae en el hueco. Truco para recordarlo: "la vara del salto alto": el que la pasa entra a la lista, y la vara no
 * cambia según el día.
 *
 * Modos (GANADORES_REELS): 'apagado' (por defecto) no hace nada; 'avisar' mide, guarda y te avisa; 'publicar' además
 * sube a las otras redes de GANADORES_REDES (tiktok,youtube por defecto). La semilla para el video del día va aparte:
 * GANADORES_SEMILLA=1. Nunca toca la agenda ni el escogedor de los 3 reels del día.
 */
const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('./queue');
const { leerEstado, diaBogota } = require('./carruseles');
const ganchos = require('../social/ganchos');

const RAIZ = path.join(__dirname, '..', '..');
const MODOS = ['apagado', 'avisar', 'publicar'];
const REDES_OTRAS = ['tiktok', 'youtube', 'facebook'];
const HORA_MS = 3600000;
const MIN_VISTAS = 100;
const HORAS_PARA_MEDIR = 48;
// Después de 14 días un reel de prueba ya no crece: deja de medirse.
const DIAS_MAX = 14;
const USOS_SEMILLA = 3;
const STAMP = /^(\d{4}-\d{2}-\d{2})_(.+)$/;
const VIDEO = /\.(mp4|mov)$/i;

function numero(valor, porDefecto) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
}

function config(env = process.env) {
  const modo = String(env.GANADORES_REELS || 'apagado').trim().toLowerCase();
  const redes = String(env.GANADORES_REDES || 'tiktok,youtube').split(/[,\s]+/).map((r) => r.trim().toLowerCase()).filter((r) => REDES_OTRAS.includes(r));
  return {
    modo: MODOS.includes(modo) ? modo : 'apagado',
    minVistas: numero(env.GANADORES_MIN_VISTAS, MIN_VISTAS),
    horas: numero(env.GANADORES_HORAS, HORAS_PARA_MEDIR),
    redes: [...new Set(redes)],
    semilla: env.GANADORES_SEMILLA === '1',
    usosSemilla: numero(env.GANADORES_USOS_SEMILLA, USOS_SEMILLA),
    archivo: env.GANADORES_ARCHIVO || path.join(RAIZ, 'data', 'programados', 'ganadores.json'),
    estado: env.PROGRAMADOS_ESTADO || path.join(RAIZ, 'data', 'programados', 'estado.json'),
    contenido: env.SELECTOR_CONTENIDO_DIR || path.join(RAIZ, 'contenido')
  };
}

function leer(fs, archivo) {
  try { return fs.readFileSync(archivo, 'utf8').trim(); } catch (_) { return ''; }
}

/** El nombre del reel sin extensión ni fecha adelante (2026-12-30_tiza-pausa.mp4 → tiza-pausa). */
function stemDe(archivo) {
  return String(archivo || '').replace(/\.[^.]+$/, '').replace(/^\d{4}-\d{2}-\d{2}_/, '');
}

/** Hora de Bogotá (UTC-5, sin horario de verano) → fecha real. */
function fechaBogota(dia, hora = '23:59') {
  return new Date(`${dia}T${hora}:00-05:00`);
}

/**
 * Los reels de prueba ya publicados, con su id de Instagram. Dos fuentes:
 *   - la agenda (estado.json de reelsProgramados): { "dia hora video": { publicado: id, archivo } }
 *   - la carpeta de publicados de la bandeja: AAAA-MM-DD_<stem>.hecho con instagram y su AAAA-MM-DD_<stem>.prueba
 * Un reel subido a mano desde la app no tiene id aquí y no entra (por ejemplo, contenido que no es de Lion).
 */
function reelsPublicados({ estado = {}, d, fs = nodeFs }) {
  const porId = new Map();
  for (const [k, e] of Object.entries(estado)) {
    if (k.startsWith('_') || !e || !e.publicado || e.publicado === 'ok') continue;
    const [dia, hora] = k.split(' ');
    porId.set(String(e.publicado), { igId: String(e.publicado), video: k.split(' ').pop(), archivo: e.archivo || null, publicadoEn: fechaBogota(dia, hora).toISOString() });
  }
  let hechos = [];
  try { hechos = fs.readdirSync(d.done).filter((f) => f.endsWith('.hecho')); } catch (_) { /* sin publicados todavía */ }
  for (const f of hechos) {
    const m = STAMP.exec(f.replace(/\.hecho$/, ''));
    if (!m) continue;
    const [, dia, stem] = m;
    if (!queue.GRADUACIONES.includes(leer(fs, path.join(d.done, `${dia}_${stem}.prueba`)).toUpperCase())) continue;
    let hecho = {};
    try { hecho = JSON.parse(leer(fs, path.join(d.done, f)) || '{}'); } catch (_) { continue; }
    const id = hecho && typeof hecho.instagram === 'string' ? hecho.instagram : null;
    if (!id || porId.has(id)) continue;
    porId.set(id, { igId: id, video: stemDe(stem), archivo: null, publicadoEn: fechaBogota(dia).toISOString() });
  }
  return [...porId.values()];
}

/** El video maestro en la carpeta de publicados: { archivo (nombre en la bandeja), ruta, stamp } o null. */
function maestroEnPublicados(reel, { d, fs = nodeFs }) {
  let archivos = [];
  try { archivos = fs.readdirSync(d.done); } catch (_) { return null; }
  const candidatos = archivos.filter((f) => VIDEO.test(f)).map((f) => ({ f, m: STAMP.exec(f) })).filter(({ m }) => m)
    .filter(({ m }) => (reel.archivo ? m[2] === reel.archivo : stemDe(m[2]) === reel.video))
    .sort((a, b) => b.m[1].localeCompare(a.m[1]));
  if (!candidatos.length) return null;
  const { f, m } = candidatos[0];
  return { archivo: m[2], stamp: m[1], ruta: path.join(d.done, f) };
}

/** Texto del post y de la voz del reel, para saber con qué cierra. */
function textosDe(reel, { d, fs = nodeFs, contenido, maestro }) {
  const partes = [];
  if (maestro) partes.push(leer(fs, path.join(d.done, `${maestro.stamp}_${maestro.archivo.replace(VIDEO, '')}.txt`)));
  for (const carpeta of ['voz', 'proximos', 'programados', 'descartados']) {
    partes.push(leer(fs, path.join(contenido, carpeta, `${reel.video}.txt`)));
    const voz = leer(fs, path.join(contenido, carpeta, `${reel.video}.voz.json`));
    try { partes.push(JSON.parse(voz || '[]').map((l) => (l && l.voz) || '').join(' ')); } catch (_) { /* voz dañada: no cuenta */ }
  }
  return partes.filter(Boolean).join('\n');
}

/** Con qué cierra: 'guia' si en algún lado pide GUÍA (la regla vieja), 'citas' si pide CITAS, 'ninguno' si nada. */
function ctaDe(texto) {
  const t = String(texto || '');
  if (/(^|[^A-Za-zÁÉÍÓÚáéíóúñÑ])GU[IÍ]A([^A-Za-zÁÉÍÓÚáéíóúñÑ]|$)/.test(t)) return 'guia';
  if (/\bCITAS\b/.test(t)) return 'citas';
  return 'ninguno';
}

/** El gancho del reel: su .gancho o la primera línea del post. */
function ganchoDe(reel, { fs = nodeFs, contenido, d, maestro }) {
  for (const carpeta of ['voz', 'proximos', 'programados', 'descartados']) {
    const g = leer(fs, path.join(contenido, carpeta, `${reel.video}.gancho`));
    if (g) return g.split('\n')[0];
  }
  if (maestro) {
    const stem = maestro.archivo.replace(VIDEO, '');
    const g = leer(fs, path.join(d.done, `${maestro.stamp}_${stem}.gancho`)) || leer(fs, path.join(d.done, `${maestro.stamp}_${stem}.txt`));
    if (g) return g.split('\n')[0];
  }
  return reel.video;
}

function leerGanadores(archivo, fs = nodeFs) {
  if (!fs.existsSync(archivo)) return { ganadores: [], medidos: {} };
  // Igual que el estado de la agenda: dañado no es vacío (volvería a avisar y a subir todo).
  const g = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  return { ganadores: Array.isArray(g.ganadores) ? g.ganadores : [], medidos: g.medidos && typeof g.medidos === 'object' ? g.medidos : {} };
}

function guardarGanadores(archivo, datos, fs = nodeFs) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(datos, null, 2));
  fs.renameSync(`${archivo}.tmp`, archivo);
}

/** ¿Ya se puede medir y todavía vale la pena? Puro. */
function tocaMedir(reel, ahora, cfg) {
  const horas = (ahora.getTime() - new Date(reel.publicadoEn).getTime()) / HORA_MS;
  return horas >= cfg.horas && horas <= DIAS_MAX * 24;
}

/** ¿Pasa la vara? Dato ausente (null) nunca gana. Puro. */
function esGanador(metricas, cfg) {
  return Boolean(metricas) && typeof metricas.views === 'number' && metricas.views >= cfg.minVistas;
}

/**
 * Copia el maestro de vuelta a la bandeja para que publishQueued lo suba a las otras redes. Lleva su .txt y .gancho,
 * un .redes solo con las redes que faltan y un .hecho con Instagram ya marcado (así nunca se vuelve a subir allá).
 * Si ya está en la bandeja (un intento anterior a medias), no se toca.
 */
function devolverABandeja(g, maestro, redes, { d, fs = nodeFs }) {
  queue.ensure(d);
  const destino = path.join(d.pending, maestro.archivo);
  if (fs.existsSync(destino)) return maestro.archivo;
  const stem = maestro.archivo.replace(VIDEO, '');
  for (const ext of ['txt', 'gancho']) {
    const origen = path.join(d.done, `${maestro.stamp}_${stem}.${ext}`);
    if (fs.existsSync(origen)) fs.copyFileSync(origen, path.join(d.pending, `${stem}.${ext}`));
  }
  fs.writeFileSync(path.join(d.pending, `${stem}.redes`), redes.join(','));
  fs.writeFileSync(path.join(d.pending, `${stem}.hecho`), JSON.stringify({ instagram: g.igId, ...g.otrasRedes }));
  fs.copyFileSync(maestro.ruta, destino);
  return maestro.archivo;
}

const NOMBRE_RED = { tiktok: 'TikTok (borrador)', youtube: 'YouTube (Short privado)', facebook: 'Facebook' };

/** Sube UN ganador por noche a las redes que le faltan. Devuelve las líneas para Jarvis. */
async function publicarEnOtrasRedes(lista, cfg, { d, fs, publicar }) {
  const lineas = [];
  for (const g of lista) {
    const faltan = cfg.redes.filter((r) => !(g.otrasRedes || {})[r]);
    if (!faltan.length) continue;
    if (g.cta !== 'citas') {
      if (!g.avisoCta) {
        lineas.push(`⚠️ "${g.gancho}" no lo subo a otras redes: cierra con ${g.cta === 'guia' ? 'GUÍA' : 'otra cosa'}, no con "comenta CITAS".`);
        g.avisoCta = true;
      }
      continue;
    }
    const maestro = maestroEnPublicados(g, { d, fs });
    if (!maestro) {
      if (!g.avisoMaestro) {
        lineas.push(`⚠️ "${g.gancho}" ganó, pero no encontré su video en /publicar/publicados para subirlo a otras redes.`);
        g.avisoMaestro = true;
      }
      continue;
    }
    const archivo = devolverABandeja(g, maestro, faltan, { d, fs });
    const res = await publicar(archivo, faltan, { d });
    const bien = [];
    const mal = [];
    for (const red of faltan) {
      const r = (res.resultados || {})[red];
      if (r && r.success) {
        g.otrasRedes = { ...g.otrasRedes, [red]: String((r.data && r.data.id) || true) };
        bien.push(NOMBRE_RED[red]);
      } else {
        mal.push(`${NOMBRE_RED[red]}: ${(r && r.error) || res.error || 'no respondió'}`);
      }
    }
    if (bien.length) lineas.push(`📤 "${g.gancho}" ya está en ${bien.join(' y ')}.`);
    if (mal.length) lineas.push(`⚠️ "${g.gancho}" no salió en ${mal.join('; ')}. Queda en /publicar y lo intento mañana.`);
    break; // uno por noche: no se llenan tus redes de golpe.
  }
  return lineas;
}

function lineaGanador(g) {
  const dias = Math.max(1, Math.round((new Date(g.medidoEn) - new Date(g.publicadoEn)) / (24 * HORA_MS)));
  const lineas = [`🏆 "${g.gancho}": ${g.vistas} vistas en ${dias} ${dias === 1 ? 'día' : 'días'} como reel de prueba.`];
  if (g.cta === 'guia') lineas.push('   Cierra con "comenta GUÍA" (la regla vieja). El agente de comentarios igual responde GUÍA.');
  if (g.cta === 'ninguno') lineas.push('   No encontré con qué cierra: revísalo antes de compartirlo.');
  return lineas.join('\n');
}

/** Una vuelta. Devuelve { success, texto, avisar, nuevos }. */
async function vuelta({ env = process.env, fs = nodeFs, ahora = () => new Date(), d = queue.dirs(env.PUBLICAR_DIR || undefined), medir, publicar } = {}) {
  const cfg = config(env);
  if (cfg.modo === 'apagado') return { success: true, texto: 'Ganadores de reels de prueba: apagado (GANADORES_REELS).', avisar: false, nuevos: [] };
  const medirReel = medir || require('../salon/metricas').metricasReel;
  const publicarPieza = publicar || require('./publishQueued').publishQueued;
  const ya = ahora();
  const datos = leerGanadores(cfg.archivo, fs);
  const yaGanaron = new Set(datos.ganadores.map((g) => g.igId));
  const reels = reelsPublicados({ estado: leerEstado(cfg.estado, fs), d, fs });
  const nuevos = [];
  const errores = [];
  for (const reel of reels) {
    if (yaGanaron.has(reel.igId) || !tocaMedir(reel, ya, cfg)) continue;
    const m = await medirReel(reel.igId, { env });
    if (m.error) errores.push(`${reel.video}: ${m.error}`);
    datos.medidos[reel.igId] = { video: reel.video, vistas: m.views, medidoEn: ya.toISOString() };
    if (!esGanador(m, cfg)) continue;
    const maestro = maestroEnPublicados(reel, { d, fs });
    const g = {
      video: reel.video,
      igId: reel.igId,
      gancho: ganchoDe(reel, { fs, contenido: cfg.contenido, d, maestro }),
      vistas: m.views,
      alcance: m.reach,
      publicadoEn: reel.publicadoEn,
      medidoEn: ya.toISOString(),
      cta: ctaDe(textosDe(reel, { d, fs, contenido: cfg.contenido, maestro })),
      otrasRedes: {},
      semillas: 0
    };
    datos.ganadores.push(g);
    nuevos.push(g);
  }
  // Se guarda antes de subir nada: si algo se cae a mitad, mañana no vuelve a avisar lo mismo.
  guardarGanadores(cfg.archivo, datos, fs);

  const lineas = [];
  if (nuevos.length) {
    lineas.push(`🏆 ${nuevos.length === 1 ? 'Un reel de prueba pasó' : `${nuevos.length} reels de prueba pasaron`} la meta de ${cfg.minVistas} vistas (${diaBogota(ya)}).`);
    for (const g of nuevos.sort((a, b) => b.vistas - a.vistas)) lineas.push(lineaGanador(g));
    lineas.push('Para no perder esas vistas, compártelo con tus seguidores desde la app de Instagram: Perfil → Reels de prueba → ábrelo → opción de compartirlo con tus seguidores. Instagram no deja hacer ese paso por la API.');
  }
  if (cfg.modo === 'publicar' && cfg.redes.length) {
    lineas.push(...await publicarEnOtrasRedes([...datos.ganadores].sort((a, b) => b.vistas - a.vistas), cfg, { d, fs, publicar: publicarPieza }));
    guardarGanadores(cfg.archivo, datos, fs);
  }
  if (errores.length && !nuevos.length) lineas.push(`⚠️ No pude medir ${errores.length} reel(s): ${errores.slice(0, 3).join('; ')}`);
  const texto = lineas.length ? lineas.join('\n') : `Ganadores de reels de prueba: ${reels.length} reels revisados, ninguno nuevo pasó ${cfg.minVistas} vistas.`;
  return { success: true, texto, avisar: lineas.length > 0, nuevos };
}

/**
 * Semilla para el video del día (GANADORES_SEMILLA=1): el ganador con más vistas que todavía no ha dado sus 3 videos.
 * Devuelve { ganador, viral, gancho } con el mismo formato de un viral del buscador, o null.
 */
function siguienteSemilla({ env = process.env, fs = nodeFs } = {}) {
  const cfg = config(env);
  if (!cfg.semilla) return null;
  let datos;
  try { datos = leerGanadores(cfg.archivo, fs); } catch (_) { return null; }
  const g = [...datos.ganadores].filter((x) => (x.semillas || 0) < cfg.usosSemilla).sort((a, b) => b.vistas - a.vistas)[0];
  if (!g) return null;
  const tipo = ganchos.tipoDe(g.gancho);
  return {
    ganador: g,
    viral: {
      ganadorDe: g.video,
      vistas: g.vistas,
      author: { handle: 'tu reel ganador' },
      explicacion: {
        gancho: g.gancho,
        formato: g.video,
        comoAdaptarlo: `Mismo gancho y misma escena que tu reel ganador "${g.gancho}" (${g.vistas} vistas), contada con otras palabras. No lo copies.`
      }
    },
    gancho: { ...tipo, ejemplos: [{ texto: g.gancho }] }
  };
}

/** Anota que el ganador ya dio un video nuevo (cuando el video salió bien). */
function anotarSemilla(igId, { env = process.env, fs = nodeFs } = {}) {
  const cfg = config(env);
  const datos = leerGanadores(cfg.archivo, fs);
  const g = datos.ganadores.find((x) => x.igId === igId);
  if (!g) return false;
  g.semillas = (g.semillas || 0) + 1;
  guardarGanadores(cfg.archivo, datos, fs);
  return true;
}

function normal(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
}

/**
 * Johan confirma "subí tal reel" (31 dic 2026): ese reel ya está con sus seguidores en Instagram y se sube una sola vez
 * a las otras redes de GANADORES_REDES (TikTok borrador, Short de YouTube privado y, si la pones, Facebook), aunque no
 * haya pasado la meta de vistas y aunque GANADORES_REELS esté en avisar. Su palabra es el sí; la regla de CITAS sigue.
 *
 * En fácil: le dices cuál subiste (por el nombre o por unas palabras del gancho), lo busco entre los reels de prueba ya
 * publicados y lo mando a las otras redes. Si hay más de uno que coincide, te pregunto cuál. Técnico: búsqueda por
 * coincidencia de texto normalizado (sin tildes) sobre el nombre y el gancho, y reutiliza publicarEnOtrasRedes, que es
 * idempotente: lo que ya subió no lo vuelve a subir. Truco: "tú dices cuál, yo lo reparto".
 */
async function confirmarSubido(busqueda, { env = process.env, fs = nodeFs, d = queue.dirs(env.PUBLICAR_DIR || undefined), publicar, ahora = () => new Date() } = {}) {
  const cfg = config(env);
  const q = normal(busqueda);
  const reels = reelsPublicados({ estado: leerEstado(cfg.estado, fs), d, fs })
    .sort((a, b) => String(b.publicadoEn).localeCompare(String(a.publicadoEn)));
  const conGancho = reels.map((r) => ({ ...r, gancho: ganchoDe(r, { fs, contenido: cfg.contenido, d, maestro: maestroEnPublicados(r, { d, fs }) }) }));
  if (!q) {
    const ultimos = conGancho.slice(0, 5).map((r) => `• ${r.video}: "${r.gancho}"`);
    return { success: false, texto: ['Dime cuál subiste, por el nombre o por unas palabras del gancho. Los últimos reels de prueba:', ...ultimos].join('\n') };
  }
  const coinciden = conGancho.filter((r) => normal(r.video).includes(q) || normal(r.gancho).includes(q));
  if (!coinciden.length) return { success: false, texto: `No encontré un reel de prueba publicado que diga "${busqueda}". Revisa el nombre o mándame otras palabras del gancho.` };
  if (coinciden.length > 1) {
    return { success: false, texto: [`Hay ${coinciden.length} reels que dicen "${busqueda}". ¿Cuál subiste?`, ...coinciden.slice(0, 5).map((r) => `• ${r.video}: "${r.gancho}"`)].join('\n') };
  }
  const reel = coinciden[0];
  if (!cfg.redes.length) return { success: false, texto: 'GANADORES_REDES está vacío: no hay otras redes a donde subirlo.' };
  const datos = leerGanadores(cfg.archivo, fs);
  let g = datos.ganadores.find((x) => x.igId === reel.igId);
  if (!g) {
    const maestro = maestroEnPublicados(reel, { d, fs });
    g = {
      video: reel.video, igId: reel.igId, gancho: reel.gancho, vistas: null, alcance: null, publicadoEn: reel.publicadoEn,
      medidoEn: null, cta: ctaDe(textosDe(reel, { d, fs, contenido: cfg.contenido, maestro })), otrasRedes: {}, semillas: 0
    };
    datos.ganadores.push(g);
  }
  g.confirmadoPorJohan = ahora().toISOString();
  g.avisoCta = false;
  g.avisoMaestro = false;
  guardarGanadores(cfg.archivo, datos, fs);
  const faltan = cfg.redes.filter((r) => !(g.otrasRedes || {})[r]);
  if (!faltan.length) return { success: true, texto: `"${g.gancho}" ya estaba en ${cfg.redes.map((r) => NOMBRE_RED[r]).join(' y ')}. No lo subo otra vez.` };
  const lineas = await publicarEnOtrasRedes([g], cfg, { d, fs, publicar: publicar || require('./publishQueued').publishQueued });
  guardarGanadores(cfg.archivo, datos, fs);
  const bien = faltan.every((r) => (g.otrasRedes || {})[r]);
  return { success: bien, texto: lineas.join('\n') || `No pude subir "${g.gancho}".` };
}

module.exports = {
  vuelta, config, reelsPublicados, maestroEnPublicados, ctaDe, tocaMedir, esGanador, leerGanadores, siguienteSemilla,
  anotarSemilla, devolverABandeja, stemDe, confirmarSubido, MIN_VISTAS, HORAS_PARA_MEDIR, MODOS
};
