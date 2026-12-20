const nodeFs = require('node:fs');

/**
 * Subida a TikTok como BORRADOR (Content Posting API, "Upload", dic 2026, ADR-017).
 *
 * En fácil: el video maestro (el que arma el agente, sin marca de agua) se manda a la bandeja de entrada de tu TikTok.
 * Te llega una notificación en la app; ahí le pones la música de TikTok que quieras, el texto y la privacidad, y lo
 * publicas tú. Es lo mismo que ya haces a mano, sin pasar el archivo por el celular. No usamos "publicar directo"
 * porque, mientras TikTok no audite la app, todo lo que se publica directo sale PRIVADO, y además esa opción obliga
 * a una pantalla con reglas de TikTok (elegir privacidad sin valor por defecto, vista previa, etc.).
 *
 * Técnico:
 *   - Scope video.upload (lo aprueba TikTok en el portal de desarrolladores; lo pide Johan).
 *   - POST /v2/post/publish/inbox/video/init/ con source FILE_UPLOAD → publish_id + upload_url (vale 1 hora).
 *   - PUT del archivo con Content-Range. Menos de 5 MB va entero; hasta 64 MB va en un solo pedazo; más grande, en
 *     pedazos de 10 MB y el sobrante se suma al último.
 *   - POST /v2/post/publish/status/fetch/ para saber si ya llegó a la bandeja (SEND_TO_USER_INBOX).
 *   - Límite de TikTok: máximo 5 borradores sin publicar por usuario en 24 horas.
 *   - Token: TIKTOK_ACCESS_TOKEN (dura 24 h) o, mejor, TIKTOK_REFRESH_TOKEN + TIKTOK_CLIENT_KEY + TIKTOK_CLIENT_SECRET,
 *     y aquí se saca uno nuevo en cada subida. El primer refresh token se saca con scripts/tiktokAutorizar.js.
 *   - Nunca agrega marcas de agua ni logos (regla de TikTok para apps).
 *   - Modos: apagado (sin token), simulado (TIKTOK_PUBLICAR=simulado: no toca la red) y api.
 */

const API = 'https://open.tiktokapis.com';
const AUTH = 'https://www.tiktok.com/v2/auth/authorize/';
const UN_PEDAZO_MAX = 64 * 1024 * 1024;
const PEDAZO = 10 * 1024 * 1024;

function mode(env = process.env) {
  if (String(env.TIKTOK_PUBLICAR || '').trim().toLowerCase() === 'simulado') return 'simulado';
  if (env.TIKTOK_ACCESS_TOKEN || (env.TIKTOK_REFRESH_TOKEN && env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET)) return 'api';
  return 'apagado';
}

function disabledReason(env = process.env) {
  if (mode(env) !== 'apagado') return null;
  return 'TikTok no está conectado: falta TIKTOK_REFRESH_TOKEN (con TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET) o TIKTOK_ACCESS_TOKEN. Se saca con node scripts/tiktokAutorizar.js.';
}

/** Cómo partir el archivo según las reglas de TikTok. */
function pedazos(tam) {
  if (!Number.isFinite(tam) || tam <= 0) throw new Error('El video está vacío.');
  if (tam <= UN_PEDAZO_MAX) return { chunkSize: tam, total: 1 };
  return { chunkSize: PEDAZO, total: Math.floor(tam / PEDAZO) };
}

async function leerJson(response) {
  const body = await response.json().catch(() => ({}));
  const err = body && body.error;
  if (!response.ok || (err && err.code && err.code !== 'ok')) {
    const codigo = (err && err.code) || `HTTP ${response.status}`;
    const extra = codigo === 'spam_risk_too_many_pending_share' ? ' (ya hay 5 borradores sin publicar en tu TikTok en las últimas 24 h)' : '';
    throw new Error(`TikTok respondió ${codigo}${extra}: ${(err && err.message) || 'sin detalle'}`);
  }
  return body;
}

/** Un token de acceso nuevo con el refresh token (o el de acceso fijo si es lo que hay). */
async function tokenDeAcceso({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (env.TIKTOK_REFRESH_TOKEN && env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET) {
    const params = new URLSearchParams({
      client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: env.TIKTOK_REFRESH_TOKEN
    });
    const response = await fetchImpl(`${API}/v2/oauth/token/`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.access_token) throw new Error(`TikTok no renovó el token: ${body.error_description || body.error || `HTTP ${response.status}`}`);
    return body.access_token;
  }
  if (env.TIKTOK_ACCESS_TOKEN) return env.TIKTOK_ACCESS_TOKEN;
  throw new Error(disabledReason(env));
}

/**
 * Manda el video a la bandeja de TikTok como borrador. Devuelve { publishId, estado }.
 * @param {{ archivo: string }} pieza ruta del video maestro en este equipo
 */
async function subirBorrador({ archivo }, { env = process.env, fetchImpl = globalThis.fetch, fs = nodeFs } = {}) {
  try {
    if (!archivo) return { success: false, error: 'Falta el archivo del video.' };
    if (mode(env) === 'simulado') return { success: true, data: { id: 'simulado-tiktok', publishId: 'simulado-tiktok', estado: 'SIMULADO', simulado: true } };
    const reason = disabledReason(env);
    if (reason) return { success: false, error: reason };
    const token = await tokenDeAcceso({ env, fetchImpl });
    const tam = fs.statSync(archivo).size;
    const { chunkSize, total } = pedazos(tam);
    const auth = { Authorization: `Bearer ${token}` };

    const init = await leerJson(await fetchImpl(`${API}/v2/post/publish/inbox/video/init/`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ source_info: { source: 'FILE_UPLOAD', video_size: tam, chunk_size: chunkSize, total_chunk_count: total } })
    }));
    const { publish_id: publishId, upload_url: uploadUrl } = init.data || {};
    if (!publishId || !uploadUrl) throw new Error('TikTok no devolvió dónde subir el video.');

    const contenido = fs.readFileSync(archivo);
    for (let i = 0; i < total; i += 1) {
      const desde = i * chunkSize;
      const hasta = i === total - 1 ? tam - 1 : desde + chunkSize - 1;
      const response = await fetchImpl(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(hasta - desde + 1), 'Content-Range': `bytes ${desde}-${hasta}/${tam}` },
        body: contenido.subarray(desde, hasta + 1)
      });
      if (!response.ok) throw new Error(`TikTok no recibió el pedazo ${i + 1} de ${total} (HTTP ${response.status}).`);
    }

    const estado = await leerJson(await fetchImpl(`${API}/v2/post/publish/status/fetch/`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ publish_id: publishId })
    }));
    const st = (estado.data && estado.data.status) || 'PROCESSING_UPLOAD';
    if (st === 'FAILED') throw new Error(`TikTok no aceptó el video: ${(estado.data && estado.data.fail_reason) || 'sin motivo'}`);
    return { success: true, data: { id: publishId, publishId, estado: st } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Permisos que se piden al autorizar. Por defecto solo video.upload (subir borradores). Para que el analista lea tu
 * TikTok (ADR-020) se agregan los de lectura: TIKTOK_SCOPES=video.upload,user.info.basic,user.info.stats,video.list.
 * Cada scope tiene que estar aprobado para la app en developers.tiktok.com.
 */
function scopes(env = process.env) {
  const lista = String(env.TIKTOK_SCOPES || 'video.upload').split(',').map((s) => s.trim()).filter(Boolean);
  return [...new Set(lista.length ? lista : ['video.upload'])].join(',');
}

/** Enlace para autorizar la app una vez (Login Kit). El state evita que otra página se haga pasar por la respuesta. */
function urlAutorizacion({ env = process.env, state }) {
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_REDIRECT_URI) throw new Error('Faltan TIKTOK_CLIENT_KEY y TIKTOK_REDIRECT_URI en el .env.');
  const q = new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, scope: scopes(env), response_type: 'code', redirect_uri: env.TIKTOK_REDIRECT_URI, state });
  return `${AUTH}?${q.toString()}`;
}

/** Cambia el código de la autorización por el refresh token (dura 365 días). */
async function canjearCodigo(code, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const params = new URLSearchParams({
    client_key: env.TIKTOK_CLIENT_KEY || '', client_secret: env.TIKTOK_CLIENT_SECRET || '', code: String(code || ''),
    grant_type: 'authorization_code', redirect_uri: env.TIKTOK_REDIRECT_URI || ''
  });
  const response = await fetchImpl(`${API}/v2/oauth/token/`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.refresh_token) throw new Error(`TikTok no entregó el token: ${body.error_description || body.error || `HTTP ${response.status}`}`);
  return { refreshToken: body.refresh_token, scope: body.scope || null, openId: body.open_id || null };
}

module.exports = { mode, disabledReason, pedazos, tokenDeAcceso, subirBorrador, scopes, urlAutorizacion, canjearCodigo, UN_PEDAZO_MAX, PEDAZO };
