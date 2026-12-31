const { getJson, toNumber } = require('../social/http');
const { parseInsights, tasaSalto } = require('../social/connectors/instagram');

/**
 * Métricas de un reel de prueba del salón (ADR-028).
 *
 * En fácil: un reel de prueba no siempre aparece en la lista normal de tus publicaciones, así que se le pregunta a
 * Instagram directo por su número (el id que dio al publicarlo): cuántas veces se vio, a cuántas personas llegó,
 * cuántos lo guardaron, compartieron o comentaron, y cuánto lo miraron en promedio.
 *
 * Técnico: GET /{ig-media-id}/insights con las métricas actuales de reels (views reemplazó a plays en 2025). Si Meta
 * rechaza el set completo se intenta uno mínimo. Dato que no llega = null, nunca 0 (regla 4 de AGENTS.md).
 */

const METRICAS = 'views,reach,saved,shares,comments,likes,ig_reels_avg_watch_time';
// Con la tasa de salto (reels_skip_rate, % que se va en los primeros 3 s, ADR-072). Meta la marca "en desarrollo": si la
// rechaza, se sigue con las de siempre.
const METRICAS_SALTO = `${METRICAS},reels_skip_rate`;
const METRICAS_MINIMAS = 'views,reach';

function config(env = process.env) {
  return {
    base: env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0',
    token: env.IG_ACCESS_TOKEN || env.FB_PAGE_ACCESS_TOKEN
  };
}

/** Del JSON de insights al formato del salón. Puro. */
function normalizar(insights = {}) {
  const avg = toNumber(insights.ig_reels_avg_watch_time);
  return {
    views: toNumber(insights.views),
    reach: toNumber(insights.reach),
    saves: toNumber(insights.saved),
    shares: toNumber(insights.shares),
    comments: toNumber(insights.comments),
    likes: toNumber(insights.likes),
    avgWatchS: avg === null ? null : Number((avg / 1000).toFixed(2)),
    skipRate: tasaSalto(insights.reels_skip_rate)
  };
}

/** Métricas de un reel por su id de Instagram. Si nada responde, todo null (sin datos), con el motivo. */
async function metricasReel(mediaId, { env = process.env, get = getJson } = {}) {
  const c = config(env);
  if (!c.token) return { ...normalizar(), error: 'Falta IG_ACCESS_TOKEN (o FB_PAGE_ACCESS_TOKEN).' };
  if (!mediaId) return { ...normalizar(), error: 'La versión no tiene id de Instagram (¿no se publicó?).' };
  let ultimo = null;
  for (const set of [METRICAS_SALTO, METRICAS, METRICAS_MINIMAS]) {
    try {
      const body = await get(`${c.base}/${encodeURIComponent(mediaId)}/insights?metric=${set}&access_token=${encodeURIComponent(c.token)}`);
      return normalizar(parseInsights(body));
    } catch (error) {
      ultimo = error.message;
    }
  }
  return { ...normalizar(), error: ultimo };
}

module.exports = { metricasReel, normalizar, METRICAS, METRICAS_SALTO };
