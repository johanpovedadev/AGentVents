const nodeFs = require('node:fs');

/**
 * Subida a YouTube Shorts (YouTube Data API v3, videos.insert, dic 2026, ADR-017).
 *
 * En fácil: el mismo video maestro sube a tu canal como PRIVADO (tu "borrador"): lo revisas en YouTube Studio y lo
 * pasas a público cuando quieras. Un video vertical de 3 minutos o menos YouTube lo muestra como Short solo.
 * La API no deja ponerle música de la biblioteca de YouTube: si quieres música en YouTube, el video maestro la
 * tiene que traer (música libre de derechos, por ejemplo de la Biblioteca de audio de YouTube Studio).
 *
 * Técnico:
 *   - OAuth 2.0 del dueño del canal: YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET y YOUTUBE_REFRESH_TOKEN, las MISMAS del
 *     agente de comentarios. videos.insert acepta youtube.upload, youtube o youtube.force-ssl (el permiso que ya
 *     tienen), según su referencia oficial. En cada subida se pide un token de acceso nuevo. La llave
 *     YOUTUBE_API_KEY del buscador no sirve para subir. Va en el reparto por defecto solo con YOUTUBE_SUBIR=1.
 *   - Subida reanudable: POST .../upload/youtube/v3/videos?uploadType=resumable con los datos → Location → PUT del archivo.
 *   - Privacidad por defecto 'private' (YOUTUBE_PRIVACIDAD = private | unlisted | public).
 *   - Cuota: la referencia oficial de videos.insert lo pone en su propio cupo de subidas (100 por día por proyecto).
 *   - Modos: apagado, simulado (YOUTUBE_PUBLICAR=simulado) y api.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const PRIVACIDADES = ['private', 'unlisted', 'public'];
const MAX_TITULO = 100;

function mode(env = process.env) {
  if (String(env.YOUTUBE_PUBLICAR || '').trim().toLowerCase() === 'simulado') return 'simulado';
  return env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET && env.YOUTUBE_REFRESH_TOKEN ? 'api' : 'apagado';
}

function disabledReason(env = process.env) {
  if (mode(env) !== 'apagado') return null;
  return 'YouTube no está conectado para subir: faltan YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET y YOUTUBE_REFRESH_TOKEN (las mismas del agente de comentarios, permiso youtube.force-ssl o youtube.upload).';
}

/** Título del Short: el titular, con #Shorts, en máximo 100 letras (límite de YouTube). */
function tituloShort(titular, texto) {
  const base = String(titular || String(texto || '').split('\n')[0] || 'Video').replace(/[<>]/g, '').trim();
  const conTag = /#shorts/i.test(base) ? base : `${base} #Shorts`;
  return conTag.length <= MAX_TITULO ? conTag : `${base.slice(0, MAX_TITULO - 8).trim()} #Shorts`;
}

async function tokenDeAcceso({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const params = new URLSearchParams({
    client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, refresh_token: env.YOUTUBE_REFRESH_TOKEN, grant_type: 'refresh_token'
  });
  const response = await fetchImpl(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) throw new Error(`Google no renovó el token de YouTube: ${body.error_description || body.error || `HTTP ${response.status}`}`);
  return body.access_token;
}

/**
 * Sube el video. Devuelve { id, privacidad, url }.
 * @param {{ archivo: string, titular?: string, texto?: string, privacidad?: string }} pieza
 */
async function subirShort({ archivo, titular, texto, privacidad }, { env = process.env, fetchImpl = globalThis.fetch, fs = nodeFs } = {}) {
  try {
    if (!archivo) return { success: false, error: 'Falta el archivo del video.' };
    const priv = String(privacidad || env.YOUTUBE_PRIVACIDAD || 'private').toLowerCase();
    if (!PRIVACIDADES.includes(priv)) return { success: false, error: `Privacidad de YouTube desconocida: ${priv}. Usa private, unlisted o public.` };
    if (mode(env) === 'simulado') return { success: true, data: { id: 'simulado-youtube', privacidad: priv, url: null, simulado: true } };
    const reason = disabledReason(env);
    if (reason) return { success: false, error: reason };

    const token = await tokenDeAcceso({ env, fetchImpl });
    const tam = fs.statSync(archivo).size;
    const metadatos = {
      snippet: { title: tituloShort(titular, texto), description: String(texto || '').slice(0, 4900), categoryId: '22' },
      status: { privacyStatus: priv, selfDeclaredMadeForKids: false }
    };
    const inicio = await fetchImpl(UPLOAD_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(tam) },
      body: JSON.stringify(metadatos)
    });
    const destino = inicio.headers && inicio.headers.get && inicio.headers.get('location');
    if (!inicio.ok || !destino) {
      const body = await inicio.json().catch(() => ({}));
      throw new Error(`YouTube no abrió la subida (HTTP ${inicio.status}): ${(body.error && body.error.message) || 'sin detalle'}`);
    }
    const subida = await fetchImpl(destino, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4', 'Content-Length': String(tam) },
      body: fs.readFileSync(archivo)
    });
    const video = await subida.json().catch(() => ({}));
    if (!subida.ok || !video.id) throw new Error(`YouTube no terminó la subida (HTTP ${subida.status}): ${(video.error && video.error.message) || 'sin detalle'}`);
    return { success: true, data: { id: video.id, privacidad: priv, url: `https://www.youtube.com/shorts/${video.id}` } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = { mode, disabledReason, tituloShort, tokenDeAcceso, subirShort, PRIVACIDADES };
