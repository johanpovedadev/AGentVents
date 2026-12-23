const { median } = require('./analytics');

/**
 * Banco de ganchos (dic 2026, ADR-016).
 *
 * En fácil: el gancho es lo que dice o muestra un video en los primeros 3 segundos para que no le pases de largo. Este
 * banco guarda los ganchos de los videos que se salieron de lo normal de SU creador, separados en dos grupos:
 *   - competencia: negocios de citas y de automatización con IA, parecidos a ti;
 *   - cuentas grandes: creadoras como melisaescobarta o vilmanunez, que ya probaron qué engancha.
 * Cada gancho se marca con su TIPO (pregunta, error común, POV, secreto, lista...) y el banco cuenta qué tipo gana
 * más veces. Un gancho solo cuenta como "validado" si su video rindió 2× o más de lo normal de su propio creador:
 * así copias fórmulas que funcionan, no solo videos con muchas vistas. El guionista toma el tipo y la estructura, y
 * lo dice con las palabras de Lion; nunca copia la frase.
 *
 * Técnico:
 *   - El texto del gancho sale de lo que la API entrega: el título del Short en YouTube y la primera línea del texto
 *     del reel en Instagram (que casi siempre es lo mismo que aparece escrito en pantalla). No se descargan videos de
 *     otros para transcribir su voz: eso va contra las condiciones de YouTube e Instagram.
 *   - Tipo por reglas fijas (sin IA, sin tokens). Funciones puras + guardar/leer en social.hook_bank (migración 006).
 *   - Multi-tenant: todo con tenant_id.
 */

const SEGMENTOS = ['competencia', 'cuenta_grande'];
// Sin grupo explícito, una cuenta de 100.000 seguidores o más se toma como cuenta grande.
const SEGUIDORES_CUENTA_GRANDE = 100000;
const SCORE_VALIDADO = 2;

// El orden importa: gana la primera regla que encaja.
const TIPOS = [
  ['pov', /^\s*pov\b/i, 'POV: pone al que mira en la situación'],
  ['error_comun', /\berror\b|\bdeja de\b|\bnunca\b|\bno hagas\b|\bestás haciendo mal\b/i, 'error común que el que mira comete'],
  ['secreto', /\bsecreto|\btruco|\bnadie te dice|\bnadie habla|\blo que no sab/i, 'secreto o truco que pocos saben'],
  ['lista', /^\s*(\d+|tres|cuatro|cinco)\s+(cosas|pasos|formas|errores|herramientas|ideas|apps)/i, 'lista corta con número'],
  ['antes_despues', /\bantes\b.*\b(ahora|después)\b|\bpas[eé] de\b/i, 'antes y después'],
  ['historia', /^\s*(yo |me |cuando |hace \w+ |mi )/i, 'historia personal en primera persona'],
  ['pregunta', /[¿?]/, 'pregunta directa al que mira'],
  ['como_hacer', /^\s*(c[oó]mo|as[ií] )/i, 'cómo hacer algo en poco tiempo']
];
const TIPO_OTRO = ['otro', null, 'frase directa'];

/** El texto del gancho: la primera frase, sin hashtags ni menciones, máximo 120 letras. null si no queda nada. */
function textoGancho(video) {
  const sinEtiquetas = String((video && video.caption) || '').replace(/[#@]\S+/g, '');
  const primera = sinEtiquetas.split(/(?<=[.!?])\s+|\n|\|/).map((p) => p.replace(/\s+/g, ' ').trim()).find(Boolean);
  return primera ? primera.slice(0, 120) : null;
}

function tipoDe(texto) {
  const t = String(texto || '');
  const [tipo, , descripcion] = TIPOS.find(([, re]) => re.test(t)) || TIPO_OTRO;
  return { tipo, descripcion };
}

/** competencia o cuenta_grande: primero lo que diga la búsqueda; si no, por seguidores. */
function segmentoDe(video, { grandes = [], segmento } = {}) {
  if (SEGMENTOS.includes(segmento)) return segmento;
  const handle = String((video && video.author && video.author.handle) || '').replace(/^@/, '').toLowerCase();
  if (handle && grandes.map((g) => String(g).replace(/^@/, '').toLowerCase()).includes(handle)) return 'cuenta_grande';
  const seg = video && video.author && video.author.followers;
  return typeof seg === 'number' && seg >= SEGUIDORES_CUENTA_GRANDE ? 'cuenta_grande' : 'competencia';
}

/**
 * Saca el gancho de cada video puntuado (salida de viralFinder.scoreVideos). Solo los que se compararon contra su
 * propio creador quedan como validados.
 */
function extraerGanchos(videos, opts = {}) {
  const out = [];
  for (const v of videos || []) {
    const texto = textoGancho(v);
    if (!texto) continue;
    const { tipo, descripcion } = tipoDe(texto);
    const score = typeof v.score === 'number' ? v.score : null;
    out.push({
      plataforma: opts.plataforma || v.plataforma || null,
      platformMediaId: v.platformMediaId,
      autor: (v.author && v.author.handle) || null,
      seguidores: (v.author && v.author.followers) ?? null,
      segmento: segmentoDe(v, opts),
      texto,
      tipo,
      descripcion,
      score,
      base: v.base || null,
      vistas: (v.metrics && v.metrics.views) ?? null,
      permalink: v.permalink || null,
      validado: v.base === 'autor' && score !== null && score >= SCORE_VALIDADO
    });
  }
  return out;
}

/**
 * Qué tipo de gancho gana más. Para cada tipo: cuántos ganchos validados hay, en cuántos creadores distintos (un
 * tipo que solo le funciona a una cuenta no es una fórmula), la mediana de su score y en qué grupos aparece.
 */
function rankingTipos(ganchos) {
  const porTipo = new Map();
  for (const g of ganchos || []) {
    if (!g.validado) continue;
    if (!porTipo.has(g.tipo)) porTipo.set(g.tipo, []);
    porTipo.get(g.tipo).push(g);
  }
  return [...porTipo.entries()].map(([tipo, lista]) => ({
    tipo,
    descripcion: (TIPOS.find(([t]) => t === tipo) || TIPO_OTRO)[2],
    validados: lista.length,
    creadores: new Set(lista.map((g) => g.autor || '?')).size,
    medianaScore: median(lista.map((g) => g.score)),
    segmentos: [...new Set(lista.map((g) => g.segmento))].sort(),
    ejemplos: [...lista].sort((a, b) => b.score - a.score).slice(0, 3)
  })).sort((a, b) => b.creadores - a.creadores || b.validados - a.validados || (b.medianaScore ?? 0) - (a.medianaScore ?? 0));
}

/** Guarda los ganchos (validados o no: los no validados sirven para comparar después). */
async function guardarGanchos(db, tenantId, ganchos) {
  for (const g of ganchos) {
    await db.query(
      `INSERT INTO social.hook_bank (tenant_id, platform, platform_media_id, author_handle, author_followers, segmento, texto,
         tipo, score, base, views, permalink, validado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (tenant_id, platform, platform_media_id) DO UPDATE SET score = EXCLUDED.score, base = EXCLUDED.base,
         views = EXCLUDED.views, validado = EXCLUDED.validado, segmento = EXCLUDED.segmento, last_seen = now()`,
      [tenantId, g.plataforma, g.platformMediaId, g.autor, g.seguidores, g.segmento, g.texto, g.tipo, g.score, g.base,
        g.vistas, g.permalink, g.validado]
    );
  }
}

/** Ganchos validados de los últimos `dias` días, del mejor al peor. Para el guionista. */
async function ganchosValidados(db, tenantId, { dias = 30, limite = 30, ahora = new Date() } = {}) {
  const desde = new Date(ahora.getTime() - dias * 86400000).toISOString();
  const filas = await db.query(
    `SELECT platform, platform_media_id, author_handle, author_followers, segmento, texto, tipo, score, base, views, permalink
       FROM social.hook_bank
      WHERE tenant_id = $1 AND validado AND last_seen >= $2
      ORDER BY score DESC NULLS LAST
      LIMIT $3`,
    [tenantId, desde, limite]
  );
  return filas.map((f) => ({
    plataforma: f.platform,
    platformMediaId: f.platform_media_id,
    autor: f.author_handle,
    seguidores: f.author_followers === null ? null : Number(f.author_followers),
    segmento: f.segmento,
    texto: f.texto,
    tipo: f.tipo,
    descripcion: (TIPOS.find(([t]) => t === f.tipo) || TIPO_OTRO)[2],
    score: f.score === null ? null : Number(f.score),
    base: f.base,
    vistas: f.views === null ? null : Number(f.views),
    permalink: f.permalink,
    validado: true
  }));
}

/** El mejor tipo para el video de hoy: el primero del ranking. null si el banco está vacío. */
function mejorTipo(ganchos) {
  const r = rankingTipos(ganchos);
  return r.length ? r[0] : null;
}

const NOMBRE_SEGMENTO = { competencia: 'competencia', cuenta_grande: 'cuentas grandes' };

/** Texto para Telegram. */
function formatBanco({ ganchos, simulado = false, avisos = [] }) {
  const validados = (ganchos || []).filter((g) => g.validado);
  const lineas = [`🪝 Banco de ganchos${simulado ? ' (SIMULADO, datos de prueba)' : ''}: ${validados.length} validados de ${(ganchos || []).length} revisados (validado = su video rindió 2× o más de lo normal de su creador).`];
  const ranking = rankingTipos(ganchos);
  if (ranking.length === 0) lineas.push('Todavía no hay ganchos validados.');
  ranking.slice(0, 5).forEach((t, i) => {
    lineas.push(`${i + 1}. ${t.descripcion}: ${t.validados} ${t.validados === 1 ? 'gancho' : 'ganchos'} en ${t.creadores} ${t.creadores === 1 ? 'creador' : 'creadores'}, mediana ${t.medianaScore}× (${t.segmentos.map((s) => NOMBRE_SEGMENTO[s]).join(' y ')})`);
    const e = t.ejemplos[0];
    lineas.push(`   Ej.: "${e.texto}" (@${e.autor || '?'}, ${e.score}×)`);
  });
  for (const a of avisos) lineas.push(`⚠️ ${a}`);
  return lineas.join('\n');
}

module.exports = {
  textoGancho, tipoDe, segmentoDe, extraerGanchos, rankingTipos, guardarGanchos, ganchosValidados, mejorTipo, formatBanco,
  TIPOS, SEGMENTOS, SCORE_VALIDADO, SEGUIDORES_CUENTA_GRANDE
};
