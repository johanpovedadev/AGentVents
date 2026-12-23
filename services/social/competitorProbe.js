/**
 * Prueba de competencia en YouTube (dic 2026). APAGADA: solo corre cuando Johan la pide (/competencia en Jarvis);
 * no guarda nada en la base de datos ni queda programada.
 *
 * En fácil: para cada canal mira suscriptores, sus 30 videos más recientes, cuáles les funcionaron mejor, cada cuánto
 * publican y, lo más útil, de qué temas que le importan al dueño de pyme NO están hablando (el hueco para Johan).
 * Sin IA: los "huecos" salen de comparar sus títulos contra la lista de temas del dueño de pyme.
 *
 * Técnico: YouTube Data API v3 con llave (YOUTUBE_API_KEY). Costo en cuota: ~3 unidades por canal (100 si hay que
 * buscarlo por nombre), de 10.000 diarias gratis.
 */
const BASE = 'https://www.googleapis.com/youtube/v3';

/** Temas que busca el dueño de pyme (documento "Estrategia de contenido: pymes y LinkedIn"), con sus palabras. */
const TEMAS_PYME = {
  'vender más / cerrar ventas': ['vender', 'ventas', 'venta', 'clientes compren', 'cerrar'],
  'conseguir clientes': ['conseguir clientes', 'atraer clientes', 'captar', 'prospect', 'leads'],
  'no perder clientes / seguimiento': ['seguimiento', 'perder clientes', 'recuperar', 'fideliz'],
  'atender WhatsApp sin estar pegado': ['whatsapp', '24/7', 'responder', 'atención'],
  'qué publicar en redes': ['publicar', 'contenido', 'instagram', 'tiktok', 'redes'],
  'casos reales de negocios pequeños': ['caso real', 'cliente real', 'negocio real', 'restaurante', 'barbería', 'clínica', 'tienda', 'heladería', 'pilates', 'gimnasio'],
  'cuánto cuesta / si vale la pena': ['cuánto cuesta', 'precio', 'vale la pena', 'costo'],
  'agenda y citas': ['agenda', 'citas', 'reservas', 'turnos'],
  'organizar el negocio / ahorrar tiempo': ['organizar', 'ahorrar tiempo', 'productividad', 'automatiza']
};

function norm(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Qué temas cubren los títulos (cuántos videos por tema) y cuáles no toca nadie. */
function temasCubiertos(titulos) {
  const t = titulos.map(norm);
  const cuenta = {};
  for (const [tema, palabras] of Object.entries(TEMAS_PYME)) {
    cuenta[tema] = t.filter((x) => palabras.some((p) => x.includes(norm(p)))).length;
  }
  return { cuenta, huecos: Object.keys(cuenta).filter((k) => cuenta[k] === 0) };
}

function mediana(nums) {
  const s = [...nums].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

async function probeChannel(ref, { key, fetchImpl = globalThis.fetch } = {}) {
  const j = async (u) => {
    const res = await fetchImpl(`${u}&key=${encodeURIComponent(key)}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((body.error && body.error.message) || `HTTP ${res.status}`);
    return body;
  };
  let q;
  if (/^UC[\w-]{20,}$/.test(ref)) q = `id=${ref}`;
  else if (ref.startsWith('@')) q = `forHandle=${encodeURIComponent(ref)}`;
  else {
    const s = await j(`${BASE}/search?part=snippet&type=channel&maxResults=1&q=${encodeURIComponent(ref)}`);
    const id = s.items && s.items[0] && s.items[0].snippet && s.items[0].snippet.channelId;
    if (!id) return { canal: ref, error: 'no encontrado' };
    q = `id=${id}`;
  }
  const ch = (await j(`${BASE}/channels?part=snippet,statistics,contentDetails&${q}`)).items?.[0];
  if (!ch) return { canal: ref, error: 'no encontrado' };
  const pl = await j(`${BASE}/playlistItems?part=contentDetails&maxResults=30&playlistId=${ch.contentDetails.relatedPlaylists.uploads}`);
  const ids = (pl.items || []).map((i) => i.contentDetails.videoId).join(',');
  const vids = ids ? ((await j(`${BASE}/videos?part=snippet,statistics&id=${ids}`)).items || []).map((v) => ({
    titulo: v.snippet.title,
    fecha: String(v.snippet.publishedAt).slice(0, 10),
    vistas: Number(v.statistics.viewCount) || 0,
    likes: Number(v.statistics.likeCount) || 0,
    comentarios: Number(v.statistics.commentCount) || 0,
    url: `https://www.youtube.com/watch?v=${v.id}`
  })) : [];
  const fechas = vids.map((v) => Date.parse(v.fecha)).sort((a, b) => b - a);
  const cadaDias = fechas.length > 1 ? Math.round((fechas[0] - fechas[fechas.length - 1]) / 864e5 / (fechas.length - 1)) : null;
  return {
    canal: ch.snippet.title,
    handle: ch.snippet.customUrl || null,
    pais: ch.snippet.country || null,
    suscriptores: Number(ch.statistics.subscriberCount) || 0,
    videosTotales: Number(ch.statistics.videoCount) || 0,
    publicaCadaDias: cadaDias,
    vistasMedianas: mediana(vids.map((v) => v.vistas)),
    top: [...vids].sort((a, b) => b.vistas - a.vistas).slice(0, 5),
    titulos: vids.map((v) => v.titulo)
  };
}

async function probeCompetitors(refs, opts = {}) {
  const canales = [];
  for (const ref of refs) {
    try { canales.push(await probeChannel(ref, opts)); } catch (e) { canales.push({ canal: ref, error: e.message }); }
  }
  const titulos = canales.flatMap((c) => c.titulos || []);
  return { canales: canales.map(({ titulos: _t, ...c }) => c), temas: temasCubiertos(titulos) };
}

/** Texto corto para Telegram. */
function formatProbe(r) {
  const out = ['🔭 Competencia en YouTube (prueba)'];
  for (const c of r.canales) {
    if (c.error) { out.push(`⚠️ ${c.canal}: ${c.error}`); continue; }
    out.push(`\n▶️ ${c.canal} · ${c.suscriptores.toLocaleString('es-CO')} subs · publica cada ~${c.publicaCadaDias ?? '?'} días · vistas típicas ${c.vistasMedianas.toLocaleString('es-CO')}`);
    for (const v of c.top.slice(0, 3)) out.push(`   ${v.vistas.toLocaleString('es-CO')} vistas · ${v.titulo.slice(0, 70)}`);
  }
  out.push(`\n🕳️ Temas del dueño de pyme que NO tocan: ${r.temas.huecos.length ? r.temas.huecos.join(' · ') : 'ninguno (todos cubiertos)'}`);
  const poco = Object.entries(r.temas.cuenta).filter(([, n]) => n > 0 && n <= 2).map(([t]) => t);
  if (poco.length) out.push(`🌱 Casi no los tocan: ${poco.join(' · ')}`);
  return out.join('\n');
}

module.exports = { probeCompetitors, probeChannel, temasCubiertos, formatProbe, TEMAS_PYME };
