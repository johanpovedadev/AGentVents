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

async function revisarLlaves(deps = {}) {
  return Promise.all([revisarInstagram(deps), revisarYoutube(deps)]);
}

function formatLlaves(resultados) {
  return ['🔑 Llaves de las redes:', ...resultados.map((r) => `${r.ok ? '✅' : '❌'} ${r.red}: ${r.motivo}`)].join('\n');
}

module.exports = { revisarLlaves, revisarInstagram, revisarYoutube, formatLlaves };
