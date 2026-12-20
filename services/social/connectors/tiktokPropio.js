const { toNumber } = require('../http');
const tiktokPublisher = require('../../publisher/tiktokPublisher');

/**
 * Conector de TU cuenta de TikTok por la API oficial (Display API), gratis (20 dic 2026, ADR-020).
 *
 * En fácil: para leer videos AJENOS de TikTok solo hay robots de pago (Apify). Pero para leer TUS videos, TikTok sí
 * tiene una puerta oficial y gratis: tú le das permiso a la app una vez y la app puede ver tus seguidores y, por cada
 * video público, cuántas vistas, likes, comentarios y compartidos tiene. Con eso el analista por fin mide TikTok, que
 * es donde publicas primero.
 *
 * Técnico:
 *   - GET  /v2/user/info/?fields=open_id,follower_count,video_count  (scope user.info.stats; open_id con user.info.basic)
 *   - POST /v2/video/list/?fields=...  body { max_count: 20, cursor }  (scope video.list). Ordena del más nuevo al
 *     más viejo; `cursor` es un tiempo en milisegundos y `has_more` dice si hay otra página.
 *   - Mismo token que el publicador (TIKTOK_REFRESH_TOKEN + TIKTOK_CLIENT_KEY + TIKTOK_CLIENT_SECRET), pero la
 *     autorización tiene que incluir esos scopes: TIKTOK_SCOPES=video.upload,user.info.basic,user.info.stats,video.list
 *     y volver a correr pnpm tiktok-autorizar.
 *   - Modos (TIKTOK_PROPIO): apagado (por defecto), simulado (datos fijos que el recolector NO guarda) y api.
 *   - TikTok no entrega guardados, alcance ni tiempo visto por esta API: quedan en null, nunca en 0.
 *   - Máximo 3 páginas de 20 (60 videos) por corrida.
 */

const API = 'https://open.tiktokapis.com';
const MODES = ['apagado', 'simulado', 'api'];
const VIDEO_FIELDS = 'id,create_time,duration,share_url,title,video_description,view_count,like_count,comment_count,share_count';
const USER_FIELDS = 'open_id,follower_count,video_count';
const POR_PAGINA = 20;
const PAGINAS_MAX = 3;

function mode(env = process.env) {
  const m = String(env.TIKTOK_PROPIO || 'apagado').trim().toLowerCase();
  return MODES.includes(m) ? m : 'apagado';
}

/** true solo cuando se leen datos reales que se pueden guardar en la base. */
function enabled(env = process.env) {
  return mode(env) === 'api' && tiktokPublisher.mode(env) === 'api';
}

/** Motivo en palabras de negocio de por qué no se lee tu TikTok. null si sí se lee. */
function disabledReason(env = process.env) {
  const m = mode(env);
  if (m === 'apagado') return 'La lectura de tu TikTok está apagada (TIKTOK_PROPIO=apagado). Para encenderla: TIKTOK_PROPIO=api y autorizar con los permisos de lectura.';
  if (m === 'simulado') return 'Tu TikTok está en modo simulado: datos de prueba que no se guardan.';
  if (tiktokPublisher.mode(env) !== 'api') return 'TikTok no está conectado: falta TIKTOK_REFRESH_TOKEN con TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET (pnpm tiktok-autorizar).';
  return null;
}

async function leer(response) {
  const body = await response.json().catch(() => ({}));
  const err = body && body.error;
  if (!response.ok || (err && err.code && err.code !== 'ok')) {
    const codigo = (err && err.code) || `HTTP ${response.status}`;
    const extra = codigo === 'scope_not_authorized'
      ? ' (la autorización no trae los permisos de lectura: pon TIKTOK_SCOPES con user.info.basic,user.info.stats,video.list y corre pnpm tiktok-autorizar)'
      : '';
    throw new Error(`TikTok respondió ${codigo}${extra}: ${(err && err.message) || 'sin detalle'}`);
  }
  return body.data || {};
}

/** Un video de la Display API al formato común de los conectores. */
function normalizeVideo(v) {
  const segundos = toNumber(v.create_time);
  return {
    platformMediaId: String(v.id),
    mediaType: 'VIDEO',
    caption: v.video_description || v.title || null,
    publishedAt: segundos === null ? null : new Date(segundos * 1000).toISOString(),
    durationS: toNumber(v.duration),
    permalink: v.share_url || null,
    metrics: {
      views: toNumber(v.view_count),
      likes: toNumber(v.like_count),
      comments: toNumber(v.comment_count),
      shares: toNumber(v.share_count),
      saves: null,
      reach: null,
      avgWatchS: null,
      skipRate: null
    }
  };
}

const SIMULADOS = [
  { id: 'sim-propio-1', create_time: 1766242800, duration: 45, title: 'Mi historia: de la oficina al agente de WhatsApp', view_count: 1830, like_count: 140, comment_count: 12, share_count: 9 },
  { id: 'sim-propio-2', create_time: 1766156400, duration: 38, title: '¿Cuántas citas pierdes por contestar tarde?', view_count: 620, like_count: 31, comment_count: 4, share_count: 1 },
  { id: 'sim-propio-3', create_time: 1766070000, duration: 49, title: 'Lo que aprendí con el agente de WhatsApp de Meta', view_count: null, like_count: null, comment_count: null, share_count: null }
];

/** Datos de tu cuenta y tus videos recientes (interfaz común: fetchAccount). */
async function fetchAccount(_account, opts = {}) {
  const env = opts.env || process.env;
  if (mode(env) === 'simulado') {
    return { account: { externalId: 'sim-open-id', followers: 412, mediaCount: SIMULADOS.length }, media: SIMULADOS.map(normalizeVideo), simulado: true };
  }
  const reason = disabledReason(env);
  if (reason) throw new Error(reason);
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const token = await (opts.tokenDeAcceso || tiktokPublisher.tokenDeAcceso)({ env, fetchImpl });
  const headers = { Authorization: `Bearer ${token}` };

  const user = (await leer(await fetchImpl(`${API}/v2/user/info/?fields=${USER_FIELDS}`, { headers }))).user || {};
  const media = [];
  let cursor;
  for (let pagina = 0; pagina < PAGINAS_MAX; pagina += 1) {
    const cuerpo = { max_count: POR_PAGINA };
    if (cursor !== undefined) cuerpo.cursor = cursor;
    const data = await leer(await fetchImpl(`${API}/v2/video/list/?fields=${VIDEO_FIELDS}`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo)
    }));
    for (const v of data.videos || []) media.push(normalizeVideo(v));
    if (!data.has_more || data.cursor === undefined || data.cursor === null) break;
    cursor = data.cursor;
  }
  return {
    account: { externalId: user.open_id || null, followers: toNumber(user.follower_count), mediaCount: toNumber(user.video_count) },
    media
  };
}

module.exports = { fetchAccount, normalizeVideo, mode, enabled, disabledReason, VIDEO_FIELDS, USER_FIELDS, POR_PAGINA, PAGINAS_MAX };
