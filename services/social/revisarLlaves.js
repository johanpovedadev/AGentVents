const { getJson } = require('./http');

/**
 * ¿Siguen vivas las llaves de las redes? (19 dic 2026, Johan: "¿será que colapsó la cuenta de donde sacamos las API?")
 *
 * En fácil: le hace a cada red la pregunta más barata posible ("¿quién soy?") con la llave guardada en el .env. Si la red
 * contesta, la llave sirve; si no, dice por qué (vencida, sin permiso, falta). Nunca muestra la llave.
 *
 * Técnico: Instagram Graph GET /{ig-id}?fields=username (0 costo de cuota de app más allá de 1 llamada) y YouTube Data
 * API videos.list?part=id (1 unidad de 10.000 al día). Las dependencias se inyectan para probar sin red.
 */

const YOUTUBE_BASE = 'https://www.googleapis.com/youtube/v3';
// Un video público cualquiera: solo se pregunta si la llave responde, no importa el video.
const YOUTUBE_VIDEO_PRUEBA = 'jNQXAC9IVRw';

async function revisarInstagram({ env = process.env, get = getJson } = {}) {
  const token = env.IG_ACCESS_TOKEN || env.FB_PAGE_ACCESS_TOKEN;
  const igId = env.IG_BUSINESS_ACCOUNT_ID;
  if (!token || !igId) return { red: 'Instagram', ok: false, motivo: 'falta IG_ACCESS_TOKEN (o FB_PAGE_ACCESS_TOKEN) o IG_BUSINESS_ACCOUNT_ID en el .env' };
  const base = env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0';
  try {
    const p = await get(`${base}/${igId}?fields=username&access_token=${encodeURIComponent(token)}`);
    return { red: 'Instagram', ok: true, motivo: `responde como @${p.username || '¿?'}` };
  } catch (error) {
    return { red: 'Instagram', ok: false, motivo: error.message };
  }
}

async function revisarYoutube({ env = process.env, get = getJson } = {}) {
  if (!env.YOUTUBE_API_KEY) return { red: 'YouTube', ok: false, motivo: 'falta YOUTUBE_API_KEY en el .env' };
  try {
    await get(`${YOUTUBE_BASE}/videos?part=id&id=${YOUTUBE_VIDEO_PRUEBA}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`);
    return { red: 'YouTube', ok: true, motivo: 'la llave responde' };
  } catch (error) {
    return { red: 'YouTube', ok: false, motivo: error.message };
  }
}

// Permisos que pide publicar en Instagram con el login de Facebook (guía de Content Publishing de Meta, dic 2026).
const PERMISOS_PUBLICAR = ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement'];

/**
 * ¿Puede el reparto publicar reels, reels de prueba y música en Instagram? (20 dic 2026, ADR-017)
 *
 * En fácil: le hace a Instagram tres preguntas que NO publican nada:
 *   1. "¿Cuántas publicaciones me quedan hoy?" (content_publishing_limit): solo contesta si el token puede publicar.
 *   2. "Búscame música" (Audio API, /ig_audio): solo contesta si la app puede ponerle música a los reels.
 *   3. Con META_APP_ID y META_APP_SECRET, "¿qué permisos tiene este token y cuándo vence?" (debug_token).
 * Los reels de prueba no piden un permiso aparte: usan el mismo de publicar.
 *
 * Técnico: tres GET de solo lectura. La llave de la app (APP_ID|APP_SECRET) solo viaja a graph.facebook.com y nunca se
 * imprime. Un resultado con ok null es informativo y no hace fallar el comando.
 */
async function revisarPermisosMeta({ env = process.env, get = getJson, ahora = new Date() } = {}) {
  const token = env.IG_ACCESS_TOKEN || env.FB_PAGE_ACCESS_TOKEN;
  const igId = env.IG_BUSINESS_ACCOUNT_ID;
  if (!token || !igId) return [];
  const base = env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0';
  const t = encodeURIComponent(token);
  const out = [];

  try {
    await get(`${base}/${igId}/content_publishing_limit?access_token=${t}`);
    out.push({ red: 'Instagram publicar reels', ok: true, motivo: 'el token puede publicar (también sirve para los reels de prueba)' });
  } catch (error) {
    out.push({ red: 'Instagram publicar reels', ok: false, motivo: `no puede publicar: ${error.message}. Falta instagram_content_publish en el token` });
  }

  try {
    const r = await get(`${base}/ig_audio?audio_type=music&search_query=pop&user_id=${igId}&access_token=${t}`);
    const n = Array.isArray(r && r.data) ? r.data.length : 0;
    out.push({ red: 'Instagram música por API', ok: true, motivo: `la Audio API responde (${n} canciones de prueba)` });
  } catch (error) {
    out.push({ red: 'Instagram música por API', ok: false, motivo: `la Audio API no responde: ${error.message}. Sin esto los reels salen con el audio del video` });
  }

  if (env.META_APP_ID && env.META_APP_SECRET) {
    try {
      const app = encodeURIComponent(`${env.META_APP_ID}|${env.META_APP_SECRET}`);
      const r = await get(`${base}/debug_token?input_token=${t}&access_token=${app}`);
      const d = (r && r.data) || {};
      const scopes = Array.isArray(d.scopes) ? d.scopes : [];
      const faltan = PERMISOS_PUBLICAR.filter((p) => !scopes.includes(p));
      const vence = Number(d.expires_at) > 0 ? `vence el ${new Date(Number(d.expires_at) * 1000).toISOString().slice(0, 10)}` : 'no vence';
      if (d.is_valid === false) out.push({ red: 'Instagram permisos del token', ok: false, motivo: 'Meta dice que el token ya no es válido' });
      else if (faltan.length) out.push({ red: 'Instagram permisos del token', ok: false, motivo: `faltan ${faltan.join(', ')} (${vence})` });
      else {
        const dias = Number(d.expires_at) > 0 ? Math.floor((Number(d.expires_at) * 1000 - ahora.getTime()) / 86400000) : null;
        out.push({ red: 'Instagram permisos del token', ok: true, motivo: `tiene los permisos de publicar; ${vence}${dias !== null && dias < 7 ? ' (¡en menos de una semana!)' : ''}` });
      }
    } catch (error) {
      out.push({ red: 'Instagram permisos del token', ok: false, motivo: `no pude leer los permisos: ${error.message}` });
    }
  } else {
    out.push({ red: 'Instagram permisos del token', ok: null, motivo: 'pon META_APP_ID en el .env (junto a META_APP_SECRET) para ver la lista de permisos y cuándo vence' });
  }
  return out;
}

async function revisarLlaves(deps = {}) {
  const base = await Promise.all([revisarInstagram(deps), revisarYoutube(deps)]);
  // Solo se preguntan los permisos de publicar si la llave de Instagram responde.
  const permisos = base[0].ok ? await revisarPermisosMeta(deps) : [];
  return [...base, ...permisos];
}

function icono(ok) {
  if (ok === null) return 'ℹ️';
  return ok ? '✅' : '❌';
}

function formatLlaves(resultados) {
  return ['🔑 Llaves de las redes:', ...resultados.map((r) => `${icono(r.ok)} ${r.red}: ${r.motivo}`)].join('\n');
}

module.exports = { revisarLlaves, revisarInstagram, revisarYoutube, revisarPermisosMeta, formatLlaves, PERMISOS_PUBLICAR };
