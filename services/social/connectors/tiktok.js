require('dotenv').config();

const { toNumber } = require('../http');
const { cleanHandle } = require('./instagram');
const simulado = require('./tiktokSimulado');

/**
 * Conector de TikTok (dic 2026).
 *
 * En fácil: TikTok no le da a una app pequeña los números de videos ajenos por su API oficial. La única forma
 * práctica es un "robot lector" de pago (Apify) que mira TikTok como lo haría una persona. Eso es scraping y la
 * regla del ecosistema dice que no se hace sin una decisión de Johan por escrito (ADR-009). Por eso este conector
 * tiene tres modos y arranca APAGADO:
 *
 *   - apagado  (por defecto): no lee nada. El recolector lo salta con el motivo.
 *   - simulado: devuelve videos inventados y siempre iguales, para probar todo el flujo sin gastar ni un peso.
 *               Nunca se guardan en la base.
 *   - apify:    lee TikTok con el actor clockworks~tiktok-scraper. Solo corre si además TIKTOK_APIFY_APROBADO=1
 *               (la aprobación de Johan) y hay APIFY_TOKEN. Precio oficial revisado el 18 dic 2026 (página Pricing
 *               del actor): USD 3,70 por cada 1.000 resultados en el plan gratis (USD 3,00 en Starter) más
 *               USD 0,001 por arranque. El plan gratis trae USD 5 de crédito al mes. Ver ADR-009.
 *
 * Técnico: misma interfaz que los otros conectores (fetchAccount) más searchVideos para buscar por palabras o
 * hashtags del nicho. Los datos que TikTok no entrega quedan en null, nunca en 0.
 */

const APIFY_ACTOR = 'clockworks~tiktok-scraper';
const MODES = ['apagado', 'simulado', 'apify'];
const VIDEO_LIMIT = 30;

function mode(env = process.env) {
  const m = String(env.TIKTOK_SOURCE || 'apagado').trim().toLowerCase();
  return MODES.includes(m) ? m : 'apagado';
}

/** true solo cuando se leen datos reales que se pueden guardar en la base. */
function enabled(env = process.env) {
  return mode(env) === 'apify' && env.TIKTOK_APIFY_APROBADO === '1' && Boolean(env.APIFY_TOKEN);
}

/** Motivo en palabras de negocio de por qué no se leen datos reales. null si sí se leen. */
function disabledReason(env = process.env) {
  const m = mode(env);
  if (m === 'apagado') return 'TikTok está apagado (TIKTOK_SOURCE=apagado) hasta que Johan decida cómo leerlo.';
  if (m === 'simulado') return 'TikTok está en modo simulado: datos de prueba que no se guardan.';
  if (env.TIKTOK_APIFY_APROBADO !== '1') return 'Falta la aprobación de Johan para leer TikTok con Apify (TIKTOK_APIFY_APROBADO=1, ver ADR-009).';
  if (!env.APIFY_TOKEN) return 'Falta APIFY_TOKEN en el .env.';
  return null;
}

/** Un video del actor de Apify al formato común de los conectores, con los datos del autor. */
function normalizeItem(item) {
  const author = item.authorMeta || {};
  const meta = item.videoMeta || {};
  return {
    platformMediaId: String(item.id),
    mediaType: 'VIDEO',
    caption: item.text || null,
    publishedAt: item.createTimeISO || (item.createTime ? new Date(item.createTime * 1000).toISOString() : null),
    durationS: toNumber(meta.duration),
    permalink: item.webVideoUrl || null,
    author: {
      handle: author.name ? cleanHandle(author.name) : null,
      followers: toNumber(author.fans),
      externalId: author.id ? String(author.id) : null,
      videoCount: toNumber(author.video)
    },
    metrics: {
      views: toNumber(item.playCount),
      likes: toNumber(item.diggCount),
      comments: toNumber(item.commentCount),
      shares: toNumber(item.shareCount),
      saves: toNumber(item.collectCount),
      reach: null,
      avgWatchS: null,
      skipRate: null
    }
  };
}

/** Corre el actor de Apify y devuelve los videos crudos. Lanza un error claro si no está permitido. */
async function runApify(input, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const reason = disabledReason(env);
  if (reason) throw new Error(reason);
  const url = `https://api.apify.com/v2/acts/${APIFY_ACTOR}/run-sync-get-dataset-items?token=${encodeURIComponent(env.APIFY_TOKEN)}`;
  const response = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (body && body.error && (body.error.message || body.error)) || `HTTP ${response.status}`;
    throw new Error(`Apify (TikTok): ${message}`);
  }
  return Array.isArray(body) ? body : [];
}

/** Interfaz común de conectores: datos de una cuenta de TikTok y sus videos recientes. */
async function fetchAccount(account, opts = {}) {
  const env = opts.env || process.env;
  const usuario = cleanHandle(account.handle);
  const items = mode(env) === 'simulado'
    ? simulado.profileItems(usuario)
    : await runApify({ profiles: [usuario], resultsPerPage: VIDEO_LIMIT, shouldDownloadVideos: false, shouldDownloadCovers: false }, { ...opts, env });
  const media = items.map(normalizeItem);
  const author = (media[0] && media[0].author) || {};
  return {
    account: { externalId: author.externalId || null, followers: author.followers ?? null, mediaCount: author.videoCount ?? null },
    media
  };
}

/** Busca videos por palabras o hashtags del nicho (lo que usa el buscador de virales). */
async function searchVideos({ terms = [], hashtags = [], perTerm = 20 } = {}, opts = {}) {
  const env = opts.env || process.env;
  const limpiosHashtags = hashtags.map((h) => String(h).replace(/^#/, '').trim()).filter(Boolean);
  const limpiosTerminos = terms.map((t) => String(t).trim()).filter(Boolean);
  if (limpiosHashtags.length === 0 && limpiosTerminos.length === 0) throw new Error('Dame al menos una palabra o un hashtag para buscar.');
  const items = mode(env) === 'simulado'
    ? simulado.searchItems([...limpiosTerminos, ...limpiosHashtags])
    : await runApify({ searchQueries: limpiosTerminos, hashtags: limpiosHashtags, resultsPerPage: perTerm, shouldDownloadVideos: false, shouldDownloadCovers: false }, { ...opts, env });
  return items.map(normalizeItem);
}

module.exports = { fetchAccount, searchVideos, normalizeItem, mode, enabled, disabledReason, APIFY_ACTOR };
