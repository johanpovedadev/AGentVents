require('dotenv').config();

const { getJson, toNumber } = require('../http');

/**
 * Conector de Instagram vía Graph API (Instagram API con Facebook Login).
 *
 * - Cuenta propia: métricas privadas (alcance, vistas, guardados, compartidos,
 *   tiempo medio). Hoy solo para la cuenta conectada en IG_BUSINESS_ACCOUNT_ID;
 *   las cuentas propias de clientes llegan con OAuth por tenant (fase 6).
 * - Competencia: Business Discovery — solo datos públicos (seguidores, likes,
 *   comentarios) de cuentas Business o Creator. Funciona para cualquier tenant
 *   porque la consulta se hace con nuestra cuenta.
 */

const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count';
const MEDIA_LIMIT = 30;
// Métricas actuales (las viejas "impressions" y "plays" se retiraron en 2025). reels_skip_rate (dic 2025) es el % que
// se va en los primeros 3 s; Meta la marca "en desarrollo", por eso si la rechaza se reintenta sin ella (ADR-071).
const REELS_METRICS_SALTO = 'reach,views,saved,shares,ig_reels_avg_watch_time,reels_skip_rate';
const REELS_METRICS = 'reach,views,saved,shares,ig_reels_avg_watch_time';
const FEED_METRICS = 'reach,views,saved,shares';
const FALLBACK_METRICS = 'reach,saved';

function config() {
  return {
    base: process.env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0',
    token: process.env.IG_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN,
    igId: process.env.IG_BUSINESS_ACCOUNT_ID
  };
}

function requireConfig() {
  const c = config();
  if (!c.token || !c.igId) {
    throw new Error('Faltan IG_ACCESS_TOKEN (o FB_PAGE_ACCESS_TOKEN) o IG_BUSINESS_ACCOUNT_ID.');
  }
  return c;
}

function cleanHandle(handle) {
  return String(handle || '').trim().replace(/^@/, '').toLowerCase();
}

/** Pasa una publicación de la Graph API al formato común de los conectores. */
function normalizeMedia(item, insights = {}) {
  return {
    platformMediaId: String(item.id),
    mediaType: item.media_product_type === 'REELS' ? 'REELS' : (item.media_type || null),
    caption: item.caption || null,
    publishedAt: item.timestamp || null,
    durationS: null,
    permalink: item.permalink || null,
    metrics: {
      views: toNumber(insights.views),
      likes: toNumber(item.like_count),
      comments: toNumber(item.comments_count),
      shares: toNumber(insights.shares),
      saves: toNumber(insights.saved),
      reach: toNumber(insights.reach),
      avgWatchS: insights.ig_reels_avg_watch_time !== undefined && insights.ig_reels_avg_watch_time !== null
        ? Number((Number(insights.ig_reels_avg_watch_time) / 1000).toFixed(2))
        : null,
      skipRate: tasaSalto(insights.reels_skip_rate)
    }
  };
}

/** La tasa de salto como fracción de 0 a 1 (Meta la puede dar en % o en fracción). Sin dato: null. */
function tasaSalto(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) return null;
  return Number((n > 1 ? n / 100 : n).toFixed(4));
}

/** Lee la respuesta de /insights (values[0].value o total_value.value) como { métrica: valor }. */
function parseInsights(body) {
  const out = {};
  for (const entry of (body && body.data) || []) {
    const value = entry.total_value ? entry.total_value.value
      : (Array.isArray(entry.values) && entry.values[0] ? entry.values[0].value : null);
    out[entry.name] = value;
  }
  return out;
}

/**
 * Métricas privadas de una publicación propia. Si la red rechaza alguna métrica
 * (pasa con publicaciones viejas o tipos sin soporte) se reintenta con un set
 * mínimo, y si también falla se devuelve vacío: mejor sin dato que un 0 falso.
 */
async function fetchInsights(c, item) {
  const sets = item.media_product_type === 'REELS' ? [REELS_METRICS_SALTO, REELS_METRICS] : [FEED_METRICS];
  for (const set of [...sets, FALLBACK_METRICS]) {
    try {
      const body = await getJson(`${c.base}/${item.id}/insights?metric=${set}&access_token=${encodeURIComponent(c.token)}`);
      return parseInsights(body);
    } catch (error) {
      // Se intenta el siguiente set de métricas.
    }
  }
  return {};
}

/** Cuenta propia: perfil + últimas publicaciones con sus métricas privadas. */
async function fetchOwn(account) {
  const c = requireConfig();
  if (account.external_id && String(account.external_id) !== String(c.igId)) {
    throw new Error('Cuenta propia sin conexión: necesita OAuth del cliente (fase 6).');
  }
  const profile = await getJson(`${c.base}/${c.igId}?fields=username,followers_count,media_count&access_token=${encodeURIComponent(c.token)}`);
  if (cleanHandle(profile.username) !== cleanHandle(account.handle)) {
    throw new Error(`La cuenta conectada es @${profile.username}, no @${cleanHandle(account.handle)}: necesita OAuth del cliente (fase 6).`);
  }
  const list = await getJson(`${c.base}/${c.igId}/media?fields=${MEDIA_FIELDS}&limit=${MEDIA_LIMIT}&access_token=${encodeURIComponent(c.token)}`);
  const media = [];
  for (const item of list.data || []) {
    media.push(normalizeMedia(item, await fetchInsights(c, item)));
  }
  return {
    account: { externalId: String(c.igId), followers: toNumber(profile.followers_count), mediaCount: toNumber(profile.media_count) },
    media
  };
}

/** Competidor: datos públicos vía Business Discovery. Falla si la cuenta no es Business/Creator. */
async function fetchCompetitor(account) {
  const c = requireConfig();
  const handle = cleanHandle(account.handle);
  const fields = `business_discovery.username(${handle}){id,username,followers_count,media_count,media.limit(${MEDIA_LIMIT}){${MEDIA_FIELDS}}}`;
  const body = await getJson(`${c.base}/${c.igId}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(c.token)}`);
  const bd = body.business_discovery;
  if (!bd) throw new Error(`@${handle} no se puede consultar: debe ser una cuenta Business o Creator.`);
  return {
    account: { externalId: String(bd.id), followers: toNumber(bd.followers_count), mediaCount: toNumber(bd.media_count) },
    media: ((bd.media && bd.media.data) || []).map((item) => normalizeMedia(item))
  };
}

/**
 * Tus últimas publicaciones (normales) con sus métricas, sin comparar el nombre de la cuenta: para el informe Kaizen,
 * que siempre lee la cuenta conectada (ADR-072). Una llamada por publicación, máximo `limite` (por defecto 15).
 */
async function fetchPropias({ limite = 15 } = {}) {
  const c = requireConfig();
  const n = Math.max(1, Math.min(MEDIA_LIMIT, Number(limite) || 15));
  const list = await getJson(`${c.base}/${c.igId}/media?fields=${MEDIA_FIELDS}&limit=${n}&access_token=${encodeURIComponent(c.token)}`);
  const media = [];
  for (const item of list.data || []) media.push(normalizeMedia(item, await fetchInsights(c, item)));
  return media;
}

/**
 * Métricas de UN reel por su id (los reels de prueba no siempre salen en la lista de /media). Para el informe Kaizen
 * (ADR-071). Devuelve el formato común o null si la red no dio nada.
 */
async function fetchMediaInsights(mediaId) {
  const c = requireConfig();
  const item = await getJson(`${c.base}/${encodeURIComponent(mediaId)}?fields=${MEDIA_FIELDS}&access_token=${encodeURIComponent(c.token)}`);
  return normalizeMedia(item, await fetchInsights(c, item));
}

/**
 * Tu público (ADR-071): a qué hora están conectados tus seguidores (online_followers, últimos 30 días, por hora) y
 * cuántos te siguieron y cuántos dejaron de seguirte (follows_and_unfollows) en los últimos `dias`. Cada parte que la
 * red no entregue queda en null (pasa con cuentas de menos de 100 seguidores), nunca en 0.
 * `ahora` se inyecta en las pruebas.
 */
async function fetchAudiencia({ dias = 28, ahora = Date.now() } = {}) {
  const c = requireConfig();
  const base = `${c.base}/${c.igId}/insights`;
  const tok = `access_token=${encodeURIComponent(c.token)}`;
  let enLinea = null;
  try {
    const body = await getJson(`${base}?metric=online_followers&period=lifetime&${tok}`);
    const entry = ((body && body.data) || []).find((e) => e.name === 'online_followers');
    enLinea = entry && Array.isArray(entry.values) ? entry.values.map((v) => v.value || {}) : null;
  } catch (_) { /* sin dato */ }
  let seguidores = null;
  try {
    const usados = Math.min(30, Math.max(1, Number(dias) || 1));
    const until = Math.floor(ahora / 1000);
    const since = until - usados * 86400;
    const body = await getJson(`${base}?metric=follows_and_unfollows&period=day&metric_type=total_value&breakdown=follow_type&since=${since}&until=${until}&${tok}`);
    const entry = ((body && body.data) || []).find((e) => e.name === 'follows_and_unfollows');
    const desglose = entry && entry.total_value && entry.total_value.breakdowns && entry.total_value.breakdowns[0];
    if (desglose) {
      seguidores = { nuevos: 0, perdidos: 0, dias: usados };
      for (const r of desglose.results || []) {
        const tipo = String((r.dimension_values || [])[0] || '').toUpperCase();
        if (tipo === 'FOLLOWER') seguidores.nuevos += toNumber(r.value) || 0;
        else if (tipo === 'NON_FOLLOWER') seguidores.perdidos += toNumber(r.value) || 0;
      }
    }
  } catch (_) { /* sin dato */ }
  return { enLinea, seguidores };
}

/** Interfaz común de conectores: datos de la cuenta y sus publicaciones recientes. */
async function fetchAccount(account) {
  return account.is_competitor ? fetchCompetitor(account) : fetchOwn(account);
}

module.exports = { fetchAccount, fetchPropias, fetchMediaInsights, fetchAudiencia, parseInsights, normalizeMedia, cleanHandle, tasaSalto };
