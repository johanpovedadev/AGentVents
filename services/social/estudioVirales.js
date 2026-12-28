const licenseService = require('../licenseService');
const { median } = require('./analytics');
const ganchos = require('./ganchos');

/**
 * Estudio semanal de virales del nicho (módulo 2 de docs/requisitos-contenido.md, 20 dic 2026).
 *
 * En fácil: el buscador de virales va guardando cada semana los videos que se salieron de lo normal de su creador
 * (el "score": 4 = sacó 4 veces sus vistas de siempre). Este estudio los junta y responde cinco preguntas con números
 * de verdad: ¿qué duración rinde más?, ¿a qué hora se publicaron los que más rinden?, ¿qué tipo de gancho?, ¿qué tema?
 * y ¿en qué red? Con eso te da tres recomendaciones para el próximo video. No le pregunta nada a una IA: solo cuenta.
 *
 * Técnico: una consulta a social.viral_video filtrada por tenant (con licencia SOCIAL), y funciones puras que agrupan
 * y sacan la mediana del score por grupo. La mediana y no el promedio, porque un solo viral gigante no debe tapar a
 * los demás. Un viral sin duración o sin fecha no entra en esa tabla (no se inventa). Un grupo con menos de 2 videos se
 * muestra pero no se recomienda.
 *
 * Truco para recordarlo: "mediana = el del medio de la fila": si pones los videos en fila por score, es el que queda
 * en la mitad; no se deja engañar por el gigante del final.
 */

const DIA_MS = 24 * 3600 * 1000;
const DIAS_DEFECTO = 14;
const MIN_POR_GRUPO = 2;
const MIN_VIDEOS = 10;
const OFFSET_BOGOTA_H = -5;

const SQL_VIRALES = `
SELECT platform, author_handle, caption, permalink, published_at, duration_s, views, score, explicacion
  FROM social.viral_video
 WHERE tenant_id = $1 AND last_seen >= $2 AND score IS NOT NULL
 ORDER BY score DESC`;

const NOMBRE_RED = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube Shorts' };

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function duracionDe(segundos) {
  const s = num(segundos);
  if (s === null || s <= 0) return null;
  if (s <= 15) return 'hasta 15 s';
  if (s <= 30) return '16 a 30 s';
  if (s <= 60) return '31 a 60 s';
  return 'más de 60 s';
}

/** Franja del día en hora de Bogotá (UTC-5, sin horario de verano). */
function franjaDe(fecha) {
  if (!fecha) return null;
  const t = new Date(fecha).getTime();
  if (!Number.isFinite(t)) return null;
  const h = new Date(t + OFFSET_BOGOTA_H * 3600 * 1000).getUTCHours();
  if (h < 6) return 'madrugada (0 a 5 a. m.)';
  if (h < 12) return 'mañana (6 a 11 a. m.)';
  if (h < 18) return 'tarde (12 a 5 p. m.)';
  return 'noche (6 a 11 p. m.)';
}

function temaDe(explicacion) {
  let e = explicacion;
  if (typeof e === 'string') {
    try { e = JSON.parse(e); } catch (_) { return null; }
  }
  return e && typeof e.tema === 'string' && e.tema.trim() ? e.tema.trim() : null;
}

/** Fila de la base a un viral limpio. */
function normalizar(fila) {
  const texto = ganchos.textoGancho({ caption: fila.caption });
  return {
    red: fila.platform,
    autor: fila.author_handle || null,
    permalink: fila.permalink || null,
    score: num(fila.score),
    vistas: num(fila.views),
    duracion: duracionDe(fila.duration_s),
    franja: franjaDe(fila.published_at),
    tema: temaDe(fila.explicacion),
    gancho: texto ? ganchos.tipoDe(texto).descripcion : null,
    texto
  };
}

/** Agrupa por una llave y saca cuántos videos y la mediana del score. Ordena de mejor a peor (y por cantidad). */
function agrupar(videos, llave) {
  const grupos = new Map();
  for (const v of videos) {
    const k = v[llave];
    if (!k || v.score === null) continue;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(v.score);
  }
  return [...grupos.entries()]
    .map(([nombre, scores]) => ({ nombre, videos: scores.length, medianaScore: Math.round(median(scores) * 10) / 10 }))
    .sort((a, b) => b.medianaScore - a.medianaScore || b.videos - a.videos || a.nombre.localeCompare(b.nombre));
}

/** El mejor grupo con al menos 2 videos (uno solo puede ser suerte). null si no hay. */
function mejor(grupos) {
  return grupos.find((g) => g.videos >= MIN_POR_GRUPO) || null;
}

/** Tres recomendaciones, cada una sacada de un número del estudio. */
function recomendar(tablas) {
  const r = [];
  const d = mejor(tablas.duracion);
  if (d) r.push(`Haz el próximo video de ${d.nombre}: los virales de esa duración rindieron ${d.medianaScore}× su normal (mediana de ${d.videos}).`);
  const g = mejor(tablas.gancho);
  if (g) r.push(`Abre con un gancho de tipo "${g.nombre}": rindió ${g.medianaScore}× en ${g.videos} virales.`);
  const f = mejor(tablas.franja);
  if (f) r.push(`Publica en la ${f.nombre.replace(/ \(.*/, '')}: ahí salieron los virales que más rindieron (${f.medianaScore}×, ${f.videos} videos).`);
  return r;
}

/** Análisis puro: no toca la base. */
function analizar(videos) {
  const tablas = {
    duracion: agrupar(videos, 'duracion'),
    franja: agrupar(videos, 'franja'),
    gancho: agrupar(videos, 'gancho'),
    tema: agrupar(videos, 'tema'),
    red: agrupar(videos, 'red').map((g) => ({ ...g, nombre: NOMBRE_RED[g.nombre] || g.nombre }))
  };
  const top = videos.filter((v) => v.score !== null).sort((a, b) => b.score - a.score).slice(0, 5);
  const avisos = [];
  if (videos.length < MIN_VIDEOS) avisos.push(`Solo hay ${videos.length} ${videos.length === 1 ? 'viral' : 'virales'} guardados: con menos de ${MIN_VIDEOS} las conclusiones son débiles. Corre pnpm ganchos o pnpm virales esta semana.`);
  return { total: videos.length, tablas, top, recomendaciones: recomendar(tablas), avisos };
}

async function estudioVirales({ tenantId, dias = DIAS_DEFECTO } = {}, deps = {}) {
  const d = { requireProduct: licenseService.requireProduct, now: () => new Date(), ...deps };
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;
  const db = d.db || require('./db');
  const ahora = d.now();
  const desde = new Date(ahora.getTime() - dias * DIA_MS);
  // El estudio sale solo los lunes y nadie llenaba antes el banco (28 dic 2026: "0 virales"). Si se le da buscador,
  // sale a buscar primero; si la búsqueda falla, el estudio sigue con lo que haya y dice por qué falló.
  let avisosBusqueda = [];
  if (d.buscar) {
    try {
      const b = await d.buscar({ tenantId });
      avisosBusqueda = (b && b.avisos) || [];
    } catch (error) {
      avisosBusqueda = [error.message];
    }
  }
  const filas = await db.query(SQL_VIRALES, [tenantId, desde.toISOString()]);
  return { success: true, data: { ...analizar(filas.map(normalizar)), avisosBusqueda, dias, fecha: ahora.toISOString().slice(0, 10) } };
}

function lineaGrupo(g) {
  return `${g.nombre}: ${g.medianaScore}× (${g.videos} ${g.videos === 1 ? 'video' : 'videos'})`;
}

const TITULOS = [
  ['duracion', 'Duración'], ['franja', 'Hora de publicación (Bogotá)'], ['gancho', 'Tipo de gancho'], ['tema', 'Tema'], ['red', 'Red']
];

/** Resumen corto para Telegram. */
function formatEstudio(result) {
  if (!result.success) return `🔬 Estudio de virales: ${result.error}`;
  const e = result.data;
  const busqueda = (e.avisosBusqueda || []).map((a) => `⚠️ No pude buscar en ${a}`);
  if (e.total === 0) return [`🔬 Estudio de virales (${e.dias} días): no hay virales guardados todavía.`, ...busqueda].join('\n');
  const lineas = [`🔬 Estudio de virales de los últimos ${e.dias} días: ${e.total} virales.`];
  for (const [k, titulo] of TITULOS) {
    const m = mejor(e.tablas[k]);
    if (m) lineas.push(`• ${titulo}: gana ${lineaGrupo(m)}`);
  }
  if (e.recomendaciones.length) {
    lineas.push('Para el próximo video:');
    e.recomendaciones.forEach((r, i) => lineas.push(`${i + 1}. ${r}`));
  }
  lineas.push('Adapta la idea con la voz de Lion; nunca republiques el video de otro (Instagram lo castiga desde el 30 abr 2026).');
  for (const a of e.avisos) lineas.push(`⚠️ ${a}`);
  lineas.push(...busqueda);
  return lineas.join('\n');
}

/** El estudio completo en Markdown, para guardar en data/estudios/. */
function markdownEstudio(result) {
  if (!result.success) return `# Estudio de virales\n\nNo se pudo hacer: ${result.error}\n`;
  const e = result.data;
  const out = [`# Estudio de virales del nicho — ${e.fecha}`, '', `Últimos ${e.dias} días, ${e.total} virales guardados. Score = veces que el video rindió frente a lo normal de su creador (mediana por grupo).`, ''];
  for (const a of e.avisos) out.push(`> ⚠️ ${a}`, '');
  for (const [k, titulo] of TITULOS) {
    out.push(`## ${titulo}`, '');
    if (!e.tablas[k].length) {
      out.push('Sin datos.', '');
      continue;
    }
    out.push('| Grupo | Videos | Score mediano |', '|---|---|---|');
    for (const g of e.tablas[k]) out.push(`| ${g.nombre} | ${g.videos} | ${g.medianaScore}× |`);
    out.push('');
  }
  out.push('## Los 5 que más rindieron', '');
  if (!e.top.length) out.push('Sin datos.');
  for (const v of e.top) {
    const autor = v.autor ? `@${String(v.autor).replace(/^@/, '')}` : 'sin autor';
    out.push(`- ${v.score}× · ${NOMBRE_RED[v.red] || v.red} · ${autor}${v.texto ? ` · "${v.texto}"` : ''}${v.permalink ? ` · ${v.permalink}` : ''}`);
  }
  out.push('', '## Recomendaciones para el próximo video', '');
  if (!e.recomendaciones.length) out.push('Todavía no hay grupos con 2 o más videos para recomendar algo con confianza.');
  e.recomendaciones.forEach((r, i) => out.push(`${i + 1}. ${r}`));
  out.push('', 'Regla: adaptar la idea con la voz de Lion, nunca republicar el video de otro.', '');
  return out.join('\n');
}

module.exports = {
  estudioVirales, analizar, normalizar, agrupar, mejor, recomendar, duracionDe, franjaDe, temaDe, formatEstudio, markdownEstudio,
  DIAS_DEFECTO, MIN_POR_GRUPO, MIN_VIDEOS
};
