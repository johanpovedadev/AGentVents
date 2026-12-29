const licenseService = require('../licenseService');
const { median, outlierScore, classify } = require('./analytics');
const { geminiModel } = require('../aiModel');
const ganchos = require('./ganchos');

/**
 * Buscador de virales (agente 1 del plan de contenido, dic 2026). Fuentes: YouTube Shorts (gratis, API oficial,
 * por defecto; ADR-013), reels de cuentas de Instagram por Business Discovery (gratis; ADR-014) y TikTok (Apify, de
 * pago; ADR-009).
 *
 * En fácil: busca en YouTube o en TikTok videos del nicho (pilates, uñas, WhatsApp para negocios...), mira cuáles sacaron
 * muchas más vistas de lo normal PARA SU PROPIO AUTOR y te explica en una línea por qué pegaron: el gancho, el
 * tema y el formato, y cómo copiar la idea para tu agente de citas. No hace guiones.
 *
 * Técnico:
 *   - "Normal" = la mediana de vistas de los videos RECIENTES DEL CREADOR (el conector los trae con creatorBaselines,
 *     sin contar el video medido; mínimo 5). Si el conector no puede, la mediana del autor en la misma búsqueda (3 o
 *     más videos) y, si tampoco, la de todo el lote (dato flojo, se avisa). Score atípico = vistas / esa mediana (el
 *     mismo "outlier score" del resto del agente). Ganador = 2× o más. Para recordarlo: "viral de verdad" = se salió
 *     de SU propio normal, no del de todos.
 *   - La explicación la da la IA leyendo SOLO el texto del video. La IA no pone números: los números salen de TikTok.
 *   - Las pruebas siempre usan la IA simulada. La IA real solo corre con ALLOW_REAL_AI=1 (regla 4 del ecosistema).
 *   - Multi-tenant: exige licencia SOCIAL del tenant (falla cerrado) y guarda en social.viral_video con tenant_id.
 */

const MIN_AUTHOR_SAMPLE = 3;
// Con los videos recientes del propio creador (no solo los que salieron en la búsqueda) hacen falta al menos 5 para que
// su "normal" sea confiable.
const MIN_CREATOR_SAMPLE = 5;
// Cuántos creadores se miran a fondo por búsqueda (cada uno gasta unas 2 unidades de la cuota gratis de YouTube).
const MAX_CREADORES = 15;
const FUENTES = ['youtube', 'instagram', 'tiktok'];
const DEFAULT_TOP = 5;

function isNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function claveAutor(v) {
  return (v.author && (v.author.externalId || v.author.handle)) || '';
}

/**
 * "Normal" del creador sacado de SUS videos recientes (no de la búsqueda), sin contar el video que se está midiendo.
 * null si no hay suficientes datos.
 */
function normalDelCreador(baselines, v) {
  const propios = baselines && baselines.get(claveAutor(v));
  if (!Array.isArray(propios)) return null;
  const otros = propios.filter((p) => p && p.id !== v.platformMediaId && isNumber(p.views)).map((p) => p.views);
  if (otros.length < MIN_CREATOR_SAMPLE) return null;
  return { mediana: median(otros), muestra: otros.length };
}

/**
 * Calcula el score de cada video contra lo normal de su creador. Función pura.
 * `baselines` (opcional): Map de creador → [{ id, views }] con sus videos recientes, que trae el conector. Es la
 * forma buena de medir: un video de una cuenta pequeña que saca 10× su normal es un viral de verdad aunque tenga
 * pocas vistas, y uno de una cuenta grande con muchas vistas pero en su normal no lo es.
 */
function scoreVideos(videos, baselines = null) {
  const seen = new Set();
  const list = (videos || []).filter((v) => {
    if (!v || !v.metrics || seen.has(v.platformMediaId)) return false;
    seen.add(v.platformMediaId);
    return true;
  });
  const batchMedian = median(list.map((v) => v.metrics.views));
  const byAuthor = new Map();
  for (const v of list) {
    const key = (v.author && v.author.handle) || '';
    if (!byAuthor.has(key)) byAuthor.set(key, []);
    byAuthor.get(key).push(v.metrics.views);
  }
  const scored = [];
  for (const v of list) {
    const creador = normalDelCreador(baselines, v);
    const own = byAuthor.get((v.author && v.author.handle) || '') || [];
    const enBusqueda = Boolean(v.author && v.author.handle) && own.filter(isNumber).length >= MIN_AUTHOR_SAMPLE;
    let base = 'lote';
    let normal = batchMedian;
    let muestraBase = list.length;
    if (creador) {
      base = 'autor';
      normal = Math.round(creador.mediana);
      muestraBase = creador.muestra;
    } else if (enBusqueda) {
      base = 'autor';
      normal = median(own);
      muestraBase = own.filter(isNumber).length;
    }
    const score = outlierScore(v.metrics.views, normal);
    const followers = v.author ? v.author.followers : null;
    scored.push({
      ...v,
      score,
      clase: classify(score),
      base,
      normal,
      muestraBase,
      vistasPorSeguidor: isNumber(v.metrics.views) && isNumber(followers) && followers > 0 ? Number((v.metrics.views / followers).toFixed(2)) : null
    });
  }
  // Primero los que se comparan contra su creador (dato confiable), luego por score.
  return scored.sort((a, b) => (a.base === b.base ? 0 : a.base === 'autor' ? -1 : 1) || (b.score ?? -1) - (a.score ?? -1));
}

/** Creadores a mirar a fondo: los de los videos con más vistas de la búsqueda, sin repetir. */
function creadoresCandidatos(videos, max = MAX_CREADORES) {
  const orden = [...(videos || [])].filter((v) => v && v.metrics && v.author && (v.author.externalId || v.author.handle))
    .sort((a, b) => (b.metrics.views ?? -1) - (a.metrics.views ?? -1));
  const out = [];
  for (const v of orden) {
    const k = claveAutor(v);
    if (!out.includes(k)) out.push(k);
    if (out.length >= max) break;
  }
  return out;
}

const TEMAS = [
  ['agenda y citas', /cita|agenda|cupo|turno|reserva/i],
  ['contestar WhatsApp', /whatsapp|mensaje|contest|respond/i],
  ['clientes que faltan', /faltan|inasist|no llega|cancel/i],
  ['trabajar solo', /sola|solo|sin recepcion|no doy abasto/i],
  ['día a día del negocio', /mi d[ií]a|rutina|detr[aá]s/i]
];

function formatoDe(texto) {
  if (/^pov/i.test(texto)) return 'POV: pone al que mira en la situación';
  if (/tutorial|paso a paso|c[oó]mo /i.test(texto)) return 'tutorial corto';
  if (/mi d[ií]a|rutina/i.test(texto)) return 'un día en la vida';
  if (/error|nunca|deja de/i.test(texto)) return 'error común';
  return 'historia corta';
}

/** Explicación sin IA (modo simulado y pruebas): reglas fijas sobre el texto. Nunca gasta tokens. */
async function explainSimulated(video) {
  const texto = String(video.caption || '').replace(/#\S+/g, '').trim();
  const gancho = texto.split(/[.!?\n]/)[0].trim().slice(0, 90) || null;
  const tema = (TEMAS.find(([, re]) => re.test(texto)) || ['tema general del negocio'])[0];
  const formato = formatoDe(texto);
  return {
    gancho,
    tema,
    formato,
    comoAdaptarlo: `Haz un ${formato} sobre "${tema}" con un clip de tus viajes de fondo y termina con "síguenos para aprender más y comenta CITAS".`,
    fuente: 'simulada'
  };
}

/** Explicación con Gemini. Solo se usa con ALLOW_REAL_AI=1; si falla, cae a la simulada y lo dice. */
function geminiExplainer({ apiKey = process.env.GEMINI_API_KEY, Gemini } = {}) {
  return async function explain(video) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const prompt = 'Eres analista de contenido para un negocio que vende un agente de WhatsApp que agenda citas a negocios pequeños en Colombia '
      + '(estudios de pilates, uñas, barberías). Lee el texto de este video corto que tuvo muchas más vistas de lo normal y responde SOLO JSON '
      + 'con las llaves gancho (la frase que engancha), tema, formato y comoAdaptarlo (una idea de video para ese negocio, en una frase). '
      + `No pongas cifras. Texto: ${JSON.stringify(String(video.caption || '').slice(0, 600))}`;
    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text());
    return { gancho: parsed.gancho || null, tema: parsed.tema || null, formato: parsed.formato || null, comoAdaptarlo: parsed.comoAdaptarlo || null, fuente: 'gemini' };
  };
}

function defaultExplainer(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiExplainer({ apiKey: env.GEMINI_API_KEY });
  return explainSimulated;
}

function defaultDeps() {
  return {
    db: require('./db'),
    tiktok: require('./connectors/tiktok'),
    youtube: require('./connectors/youtubeVirales'),
    instagram: require('./connectors/instagramVirales'),
    requireProduct: licenseService.requireProduct,
    explain: defaultExplainer()
  };
}

async function saveVirals(db, tenantId, platform, term, virals) {
  for (const v of virals) {
    const m = v.metrics;
    await db.query(
      `INSERT INTO social.viral_video (tenant_id, platform, platform_media_id, author_handle, author_followers, caption, permalink,
         published_at, duration_s, views, likes, comments, shares, saves, score, base, search_terms, explicacion)
       VALUES ($1, $18, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       ON CONFLICT (tenant_id, platform, platform_media_id) DO UPDATE SET views = EXCLUDED.views, likes = EXCLUDED.likes,
         comments = EXCLUDED.comments, shares = EXCLUDED.shares, saves = EXCLUDED.saves, score = EXCLUDED.score,
         explicacion = EXCLUDED.explicacion, last_seen = now()`,
      [tenantId, v.platformMediaId, v.author && v.author.handle, v.author && v.author.followers, v.caption, v.permalink,
        v.publishedAt, v.durationS, m.views, m.likes, m.comments, m.shares, m.saves, v.score, v.base, String(term).slice(0, 300), v.explicacion, platform]
    );
  }
}

const NOMBRES = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };

/**
 * Busca, puntúa, explica y guarda los virales de un tenant.
 * `fuente`: 'youtube' (gratis, por defecto), 'instagram' (gratis, necesita `cuentas`) o 'tiktok' (Apify).
 * También se elige con VIRALES_FUENTE.
 * Con la fuente en modo simulado nunca escribe en la base (son datos inventados).
 */
async function findVirals({ tenantId, terms = [], hashtags = [], cuentas = [], top = DEFAULT_TOP, perTerm, fuente, segmento, grandes = [] } = {}, deps = {}) {
  const all = { ...defaultDeps(), ...deps };
  const { db, requireProduct, explain } = all;
  const plataforma = String(fuente || process.env.VIRALES_FUENTE || 'youtube').trim().toLowerCase();
  if (!FUENTES.includes(plataforma)) return { success: false, error: `Fuente de virales desconocida: ${plataforma}. Usa youtube, instagram o tiktok.` };
  const conector = all[plataforma];
  const nombre = NOMBRES[plataforma];
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;

  const simulado = conector.mode() === 'simulado';
  if (!simulado && !conector.enabled()) return { success: false, error: conector.disabledReason() };

  let videos;
  try {
    videos = await conector.searchVideos({ terms, hashtags, cuentas, perTerm });
  } catch (error) {
    return { success: false, error: `No se pudo buscar en ${nombre}: ${error.message}` };
  }

  const avisos = (videos && Array.isArray(videos.avisos)) ? [...videos.avisos] : [];
  let baselines = null;
  if (typeof conector.creatorBaselines === 'function') {
    try {
      baselines = await conector.creatorBaselines(creadoresCandidatos(videos));
    } catch (error) {
      avisos.push(`no pude traer los videos recientes de cada creador (${error.message}); comparé contra la búsqueda`);
    }
  }
  const scored = scoreVideos(videos, baselines);
  const winners = scored.filter((v) => v.clase === 'ganador').slice(0, Math.max(1, top));
  for (const v of winners) {
    try {
      v.explicacion = await explain(v);
    } catch (error) {
      v.explicacion = { ...(await explainSimulated(v)), fuente: 'simulada', aviso: `La IA falló (${error.message}); explicación por reglas.` };
    }
  }

  const term = [...terms, ...hashtags.map((h) => `#${String(h).replace(/^#/, '')}`), ...cuentas.map((c) => `@${String(c).replace(/^@/, '')}`)].join(', ');
  if (!simulado && winners.length > 0) await saveVirals(db, tenantId, plataforma, term, winners);
  // Banco de ganchos: el gancho de cada video medido, validado o no (ADR-016). Lo simulado no se guarda.
  const ganchosHallados = ganchos.extraerGanchos(scored, { plataforma, segmento, grandes });
  if (!simulado && ganchosHallados.length > 0) await ganchos.guardarGanchos(db, tenantId, ganchosHallados);

  return { success: true, data: { simulado, plataforma, buscados: scored.length, ganadores: winners, busqueda: term, avisos, ganchos: ganchosHallados } };
}

function fmt(n) {
  return isNumber(n) ? n.toLocaleString('es-CO') : 's/d';
}

/** Texto para Telegram. */
function formatVirals(result) {
  const d = result.data;
  const head = `🔥 Virales de ${NOMBRES[d.plataforma] || 'TikTok'}${d.simulado ? ' (SIMULADO, datos de prueba)' : ''} — "${d.busqueda}": ${d.ganadores.length} de ${d.buscados} videos rinden 2× o más de lo normal de su creador.`;
  const pie = (d.avisos || []).length ? `\n⚠️ No se pudieron leer: ${d.avisos.join('; ')}` : '';
  if (d.ganadores.length === 0) return `${head}\nNinguno se salió de lo normal esta vez.${pie}`;
  const lines = d.ganadores.map((v, i) => {
    const e = v.explicacion || {};
    return [
      `${i + 1}. @${(v.author && v.author.handle) || '?'} · ${fmt(v.metrics.views)} vistas · ${v.score}× ${v.base === 'autor'
        ? `lo normal de su cuenta (${fmt(v.normal)} vistas, en ${v.muestraBase} videos)`
        : 'lo normal de la búsqueda (dato flojo: no vi sus otros videos)'}`,
      `   Gancho: ${e.gancho || 's/d'} | Tema: ${e.tema || 's/d'} | Formato: ${e.formato || 's/d'}`,
      `   Para ti: ${e.comoAdaptarlo || 's/d'}`,
      v.permalink ? `   ${v.permalink}` : null
    ].filter(Boolean).join('\n');
  });
  return [head, ...lines].join('\n') + pie;
}

module.exports = { findVirals, scoreVideos, creadoresCandidatos, normalDelCreador, MIN_CREATOR_SAMPLE, explainSimulated, geminiExplainer, defaultExplainer, formatVirals };
