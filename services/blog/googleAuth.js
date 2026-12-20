/**
 * Conexión de Google para el blog (Search Console, AdSense, Blogger y, cuando haya permiso, Google Ads) — dic 2026, ADR-019.
 *
 * En fácil: es como prestarle al servidor una llave de tu casa que solo abre ciertas puertas (leer Search Console,
 * leer AdSense y escribir borradores en Blogger). Tú la entregas UNA vez desde tu PC (scripts/blogAutorizar.js) y el
 * servidor la guarda en su .env. Cada vez que trabaja, cambia esa llave por un pase de una hora.
 * Técnico: OAuth 2.0 con "refresh token" (access_type=offline). Se usa el MISMO cliente OAuth del proyecto de Google
 * Cloud que ya tiene YouTube (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET), salvo que pongas GOOGLE_BLOG_CLIENT_ID y
 * GOOGLE_BLOG_CLIENT_SECRET. El refresh token va en GOOGLE_BLOG_REFRESH_TOKEN (nunca en el repo ni en mensajes).
 * Truco para recordarlo: "refresh = la llave que dura, access = el pase de una hora".
 *
 * Modos: apagado (faltan datos: no se llama a Google), simulado (BLOG_GOOGLE=simulado, para pruebas) y api.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

// Solo lo necesario: leer Search Console, leer AdSense, borradores en Blogger y el Planificador de palabras (Google Ads).
const SCOPES = [
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/adsense.readonly',
  'https://www.googleapis.com/auth/blogger',
  'https://www.googleapis.com/auth/adwords'
];

function limpio(v) {
  return String(v || '').trim();
}

function credenciales(env = process.env) {
  return {
    clientId: limpio(env.GOOGLE_BLOG_CLIENT_ID || env.YOUTUBE_CLIENT_ID),
    clientSecret: limpio(env.GOOGLE_BLOG_CLIENT_SECRET || env.YOUTUBE_CLIENT_SECRET),
    refreshToken: limpio(env.GOOGLE_BLOG_REFRESH_TOKEN)
  };
}

function mode(env = process.env) {
  if (limpio(env.BLOG_GOOGLE).toLowerCase() === 'simulado') return 'simulado';
  const c = credenciales(env);
  return c.clientId && c.clientSecret && c.refreshToken ? 'api' : 'apagado';
}

function motivoApagado(env = process.env) {
  const c = credenciales(env);
  if (!c.clientId || !c.clientSecret) return 'Falta el cliente OAuth de Google (YOUTUBE_CLIENT_ID y YOUTUBE_CLIENT_SECRET en el .env).';
  return 'Falta autorizar Google para el blog: en tu PC dale doble clic a scripts\\windows\\autorizar_google_blog.bat.';
}

function urlAutorizacion({ env = process.env, redirectUri, state }) {
  const { clientId } = credenciales(env);
  if (!clientId) throw new Error(motivoApagado(env));
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state
  });
  return `${AUTH_URL}?${q.toString()}`;
}

async function leerJson(res) {
  const text = await res.text();
  try { return text ? JSON.parse(text) : {}; } catch (_) { return { error: text.slice(0, 200) }; }
}

/** Cambia el código que devuelve Google por el refresh token (paso único desde el PC). */
async function canjearCodigo(code, { env = process.env, redirectUri, fetchImpl = globalThis.fetch }) {
  const { clientId, clientSecret } = credenciales(env);
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }).toString()
  });
  const body = await leerJson(res);
  if (!res.ok || !body.refresh_token) {
    throw new Error(`Google no entregó la llave: ${body.error_description || body.error || `HTTP ${res.status}`}`);
  }
  return { refreshToken: body.refresh_token, scope: body.scope || '' };
}

/** Pase de una hora para llamar a las API (se pide uno nuevo en cada corrida). */
function crearSesionGoogle({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  let cache = null;
  async function accessToken() {
    if (cache && cache.vence > Date.now() + 60_000) return cache.token;
    const { clientId, clientSecret, refreshToken } = credenciales(env);
    if (!refreshToken) throw new Error(motivoApagado(env));
    const res = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }).toString()
    });
    const body = await leerJson(res);
    if (!res.ok || !body.access_token) {
      const e = new Error(`Google no renovó el permiso del blog: ${body.error_description || body.error || `HTTP ${res.status}`}`);
      e.status = res.status;
      throw e;
    }
    cache = { token: body.access_token, vence: Date.now() + (Number(body.expires_in) || 3600) * 1000 };
    return cache.token;
  }

  /** fetch con el pase puesto. Devuelve el JSON o lanza un error con status y detalle (sin llaves). */
  async function pedir(url, { method = 'GET', body, headers = {} } = {}) {
    const token = await accessToken();
    const res = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await leerJson(res);
    if (!res.ok) {
      const msg = (data.error && (data.error.message || data.error)) || `HTTP ${res.status}`;
      const e = new Error(String(msg).slice(0, 300));
      e.status = res.status;
      throw e;
    }
    return data;
  }

  return { accessToken, pedir };
}

module.exports = { SCOPES, TOKEN_URL, credenciales, mode, motivoApagado, urlAutorizacion, canjearCodigo, crearSesionGoogle };
