require('dotenv').config();

const { getJson, toNumber } = require('../http');
const { cleanHandle } = require('./instagram');
const tiktokSimulado = require('./tiktokSimulado');

/**
 * Fuente GRATIS de virales de Instagram: Business Discovery de la Graph API (ADR-014, dic 2026).
 *
 * En fácil: le das una lista de cuentas de Instagram que te sirven de referencia (curiosfer, competidores, estudios
 * de pilates...) y trae sus reels recientes con vistas, likes y comentarios. Como compara cada reel contra lo normal
 * DE ESA MISMA CUENTA, encuentra los que se salieron de lo normal. Usa tu propia cuenta de empresa de Instagram y el
 * token que ya tiene el recolector: no cuesta plata y está dentro de las reglas de Meta.
 *
 * Técnico:
 *   - GET /{IG_BUSINESS_ACCOUNT_ID}?fields=business_discovery.username(x){followers_count,media{...,view_count}}.
 *     view_count solo existe en Business Discovery (referencia de IG Media).
 *   - Solo cuentas Business o Creator; una cuenta personal o con restricción de edad no devuelve datos. Esas se
 *     saltan y se avisa, sin frenar a las demás.
 *   - Solo videos (VIDEO o REELS): las fotos no tienen vistas.
 *   - No busca por palabras ni hashtags: la búsqueda por hashtag de Meta no da vistas ni autor (ver ADR-013).
 *   - Modos: apagado (sin token), api y simulado (IG_VIRALES=simulado, datos fijos sin red que no se guardan).
 */

const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count,view_count';
const MAX_MEDIA = 50;

function config(env) {
  return {
    base: env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0',
    token: env.IG_ACCESS_TOKEN || env.FB_PAGE_ACCESS_TOKEN,
    igId: env.IG_BUSINESS_ACCOUNT_ID
  };
}

function mode(env = process.env) {
  if (String(env.IG_VIRALES || '').trim().toLowerCase() === 'simulado') return 'simulado';
  const c = config(env);
  return c.token && c.igId ? 'api' : 'apagado';
}

function enabled(env = process.env) {
  return mode(env) === 'api';
}

function disabledReason(env = process.env) {
  const m = mode(env);
  if (m === 'simulado') return 'Instagram está en modo simulado: datos de prueba que no se guardan.';
  if (m === 'apagado') return 'Faltan IG_ACCESS_TOKEN (o FB_PAGE_ACCESS_TOKEN) e IG_BUSINESS_ACCOUNT_ID en el .env.';
  return null;
}

function esVideo(item) {
  return item.media_product_type === 'REELS' || item.media_type === 'VIDEO';
}

/** Un reel de Business Discovery al formato común, con la cuenta como autor. */
function normalizeReel(item, cuenta) {
  return {
    platformMediaId: String(item.id),
    mediaType: item.media_product_type === 'REELS' ? 'REELS' : (item.media_type || null),
    caption: item.caption || null,
    publishedAt: item.timestamp || null,
    durationS: null,
    permalink: item.permalink || null,
    author: { handle: cuenta.handle, externalId: cuenta.id || null, followers: toNumber(cuenta.followers), videoCount: toNumber(cuenta.mediaCount) },
    metrics: {
      views: toNumber(item.view_count),
      likes: toNumber(item.like_count),
      comments: toNumber(item.comments_count),
      shares: null,
      saves: null,
      reach: null,
      avgWatchS: null,
      skipRate: null
    }
  };
}

function simulados(handles) {
  return handles.flatMap((handle) => tiktokSimulado.profileItems(handle).map((it) => normalizeReel(
    {
      id: `ig-${it.id}`, caption: it.text, media_type: 'VIDEO', media_product_type: 'REELS', timestamp: it.createTimeISO,
      permalink: `https://www.instagram.com/reel/${it.id}/`, like_count: it.diggCount, comments_count: it.commentCount, view_count: it.playCount
    },
    { handle, id: it.authorMeta.id, followers: it.authorMeta.fans, mediaCount: it.authorMeta.video }
  )));
}

/**
 * Reels recientes de las cuentas dadas. Devuelve la lista de videos; `lista.avisos` trae las cuentas que no se
 * pudieron leer y por qué. Si ninguna se pudo leer, lanza el error con los motivos.
 * @param {{ cuentas?: string[], perTerm?: number }} q
 */
async function searchVideos({ cuentas = [], perTerm = 25 } = {}, opts = {}) {
  const env = opts.env || process.env;
  const handles = [...new Set(cuentas.map(cleanHandle).filter(Boolean))];
  if (handles.length === 0) throw new Error('Dame al menos una cuenta de Instagram (--cuentas curiosfer,otra).');
  if (mode(env) === 'simulado') {
    const lista = simulados(handles);
    lista.avisos = [];
    return lista;
  }
  const reason = disabledReason(env);
  if (reason) throw new Error(reason);

  const c = config(env);
  const limite = Math.min(Math.max(1, Number(perTerm) || 25), MAX_MEDIA);
  const lista = [];
  const avisos = [];
  for (const handle of handles) {
    const fields = `business_discovery.username(${handle}){id,username,followers_count,media_count,media.limit(${limite}){${MEDIA_FIELDS}}}`;
    try {
      const body = await getJson(`${c.base}/${c.igId}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(c.token)}`);
      const bd = body.business_discovery;
      if (!bd) throw new Error('debe ser una cuenta Business o Creator');
      const cuenta = { handle, id: bd.id ? String(bd.id) : null, followers: bd.followers_count, mediaCount: bd.media_count };
      for (const item of (bd.media && bd.media.data) || []) {
        if (esVideo(item)) lista.push(normalizeReel(item, cuenta));
      }
    } catch (error) {
      avisos.push(`@${handle}: ${error.message}`);
    }
  }
  if (lista.length === 0 && avisos.length === handles.length) throw new Error(`ninguna cuenta se pudo leer (${avisos.join('; ')})`);
  lista.avisos = avisos;
  return lista;
}

module.exports = { mode, enabled, disabledReason, searchVideos, normalizeReel, PLATFORM: 'instagram', NOMBRE: 'Instagram' };
