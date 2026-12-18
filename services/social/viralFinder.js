const licenseService = require('../licenseService');
const { median, outlierScore, classify } = require('./analytics');
const { geminiModel } = require('../aiModel');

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
 *   - "Normal" = la mediana de vistas del autor en la misma búsqueda (si tiene 3 videos o más) o, si no, la mediana
 *     de todo el lote. Score atípico = vistas / esa mediana (el mismo "outlier score" del resto del agente).
 *     Ganador = 2× o más.
 *   - La explicación la da la IA leyendo SOLO el texto del video. La IA no pone números: los números salen de TikTok.
 *   - Las pruebas siempre usan la IA simulada. La IA real solo corre con ALLOW_REAL_AI=1 (regla 4 del ecosistema).
 *   - Multi-tenant: exige licencia SOCIAL del tenant (falla cerrado) y guarda en social.viral_video con tenant_id.
 */

const MIN_AUTHOR_SAMPLE = 3;
const FUENTES = ['youtube', 'instagram', 'tiktok'];
const DEFAULT_TOP = 5;

function isNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Calcula el score de cada video contra lo normal de su autor (o del lote). Función pura. */
function scoreVideos(videos) {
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
    const own = byAuthor.get((v.author && v.author.handle) || '') || [];
    const useAuthor = Boolean(v.author && v.author.handle) && own.filter(isNumber).length >= MIN_AUTHOR_SAMPLE;
    const base = useAuthor ? median(own) : batchMedian;
    const score = outlierScore(v.metrics.views, base);
    const followers = v.author ? v.author.followers : null;
    scored.push({
      ...v,
      score,
      clase: classify(score),
      base: useAuthor ? 'autor' : 'lote',
      vistasPorSeguidor: isNumber(v.metrics.views) && isNumber(followers) && followers > 0 ? Number((v.metrics.views / followers).toFixed(2)) : null
    });
  }
  return scored.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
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
    comoAdaptarlo: `Haz un ${formato} sobre "${tema}" con un clip de tus viajes de fondo y termina con "escribe GUÍA".`,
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
async function findVirals({ tenantId, terms = [], hashtags = [], cuentas = [], top = DEFAULT_TOP, perTerm, fuente } = {}, deps = {}) {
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

  const scored = scoreVideos(videos);
  const winners = scored.filter((v) => v.clase === 'ganador').slice(0, Math.max(1, top));
  for (const v of winners) {
    try {
      v.explicacion = await explain(v);
    } catch (error) {
      v.explicacion = { ...(await explainSimulated(v)), fuente: 'simulada', aviso: `La IA falló (${error.message}); explicación por reglas.` };
    }
  }

  const avisos = (videos && Array.isArray(videos.avisos)) ? videos.avisos : [];
  const term = [...terms, ...hashtags.map((h) => `#${String(h).replace(/^#/, '')}`), ...cuentas.map((c) => `@${String(c).replace(/^@/, '')}`)].join(', ');
  if (!simulado && winners.length > 0) await saveVirals(db, tenantId, plataforma, term, winners);

  return { success: true, data: { simulado, plataforma, buscados: scored.length, ganadores: winners, busqueda: term, avisos } };
}

function fmt(n) {
  return isNumber(n) ? n.toLocaleString('es-CO') : 's/d';
}

/** Texto para Telegram. */
function formatVirals(result) {
  const d = result.data;
  const head = `🔥 Virales de ${NOMBRES[d.plataforma] || 'TikTok'}${d.simulado ? ' (SIMULADO, datos de prueba)' : ''} — "${d.busqueda}": ${d.ganadores.length} de ${d.buscados} videos rinden 2× o más.`;
  const pie = (d.avisos || []).length ? `\n⚠️ No se pudieron leer: ${d.avisos.join('; ')}` : '';
  if (d.ganadores.length === 0) return `${head}\nNinguno se salió de lo normal esta vez.${pie}`;
  const lines = d.ganadores.map((v, i) => {
    const e = v.explicacion || {};
    return [
      `${i + 1}. @${(v.author && v.author.handle) || '?'} · ${fmt(v.metrics.views)} vistas · ${v.score}× lo normal de su ${v.base === 'autor' ? 'cuenta' : 'búsqueda'}`,
      `   Gancho: ${e.gancho || 's/d'} | Tema: ${e.tema || 's/d'} | Formato: ${e.formato || 's/d'}`,
      `   Para ti: ${e.comoAdaptarlo || 's/d'}`,
      v.permalink ? `   ${v.permalink}` : null
    ].filter(Boolean).join('\n');
  });
  return [head, ...lines].join('\n') + pie;
}

module.exports = { findVirals, scoreVideos, explainSimulated, geminiExplainer, defaultExplainer, formatVirals };
