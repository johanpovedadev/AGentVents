/**
 * Busca HELADERÍAS CON DOMICILIO en Google Maps con Apify y las carga como prospectos en Lion Platform (1 dic 2026).
 *
 * En fácil: el bot de la heladería ya está probado con pedidos reales (sabores, toppings, domicilio), así que se le
 * ofrece primero a negocios iguales. Apify es un "robot de búsqueda" que lee Google Maps por nosotros (el actor
 * compass/crawler-google-places) y devuelve nombre, teléfono, dirección, calificación y opciones de servicio.
 *
 * Reglas:
 *  - Solo celulares (para WhatsApp) y negocios abiertos.
 *  - Domicilio: si Google Maps dice que NO hace domicilio, se descarta; si no dice nada, entra (se pregunta en el chat).
 *  - Sin repetidos: se compara por teléfono contra lo que ya está en el CRM y dentro del mismo lote.
 *  - Entran como POR_CONTACTAR y fuente GOOGLE_MAPS; Jarvis las prioriza en el plan del día.
 */

const APIFY_ACTOR = 'compass~crawler-google-places';
const DEFAULT_SEARCHES = ['heladería a domicilio', 'heladería', 'helados y postres a domicilio'];

function digits(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('3')) return `57${d}`;
  return d;
}

/** Celular colombiano (los fijos no sirven para WhatsApp). */
function mobile(phone) {
  const d = digits(phone);
  return /^573\d{9}$/.test(d) ? d : null;
}

const DELIVERY_KEYS = /^(domicilio|entrega a domicilio|delivery|env[ií]o a domicilio|entrega sin contacto)$/i;
const SERVICE_GROUPS = /opciones de servicio|service options|servicios/i;

/** ¿Hace domicilio según Google Maps? 'si' | 'no' | 'desconocido'. */
function delivery(place) {
  const info = (place && place.additionalInfo) || {};
  let seen = null;
  for (const [group, items] of Object.entries(info)) {
    if (!SERVICE_GROUPS.test(group) || !Array.isArray(items)) continue;
    for (const item of items) {
      for (const [k, v] of Object.entries(item || {})) {
        if (DELIVERY_KEYS.test(k.trim())) seen = seen === true ? true : Boolean(v);
      }
    }
  }
  if (seen === true) return 'si';
  if (seen === false) return 'no';
  const text = `${place && place.description || ''} ${(place && place.categories || []).join(' ')}`;
  return /domicilio|delivery/i.test(text) ? 'si' : 'desconocido';
}

/** Fila para POST /prospects/import, o null si no sirve. */
function toProspect(place, city) {
  if (!place || place.permanentlyClosed || place.temporarilyClosed) return null;
  const phone = mobile(place.phoneUnformatted || place.phone);
  if (!phone || !place.title) return null;
  const dom = delivery(place);
  if (dom === 'no') return null;
  const rating = place.totalScore ? `⭐ ${place.totalScore}${place.reviewsCount ? ` (${place.reviewsCount} reseñas)` : ''}` : 'sin calificación';
  return {
    businessName: String(place.title).slice(0, 200),
    phone,
    businessType: 'Heladería',
    address: place.address || place.street || undefined,
    zone: place.neighborhood || undefined,
    city: place.city || city || undefined,
    website: place.website || undefined,
    contactChannel: 'WHATSAPP',
    source: 'GOOGLE_MAPS',
    priorityReason: `Heladería en Google Maps ${rating} · domicilio: ${dom === 'si' ? 'sí' : 'por confirmar'}${place.categoryName ? ` · ${place.categoryName}` : ''}`,
    temperature: 'COLD'
  };
}

/** Llama al actor de Apify y devuelve los lugares (síncrono: espera a que termine). */
async function fetchPlaces({ token, city = 'Bogotá', searches = DEFAULT_SEARCHES, max = 80, fetchImpl = fetch }) {
  if (!token) return { success: false, error: 'Falta APIFY_TOKEN (créalo en apify.com → Settings → Integrations).' };
  const url = `https://api.apify.com/v2/acts/${APIFY_ACTOR}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;
  const body = {
    searchStringsArray: searches,
    locationQuery: `${city}, Colombia`,
    maxCrawledPlacesPerSearch: max,
    language: 'es',
    skipClosedPlaces: true
  };
  try {
    const res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return { success: false, error: `Apify respondió ${res.status}` };
    const data = await res.json();
    return { success: true, data: Array.isArray(data) ? data : [] };
  } catch (e) {
    return { success: false, error: `No fue posible hablar con Apify: ${e.message}` };
  }
}

/** Filtra, quita repetidos (contra el CRM y en el lote) y carga en Lion Platform. */
async function importHeladerias({ client, places, city }) {
  const existing = await client.listProspects();
  if (!existing.success) return { success: false, error: existing.error };
  const known = new Set((existing.data || []).map((p) => digits(p.phone)).filter(Boolean));
  const rows = [];
  const stats = { encontrados: (places || []).length, sinCelular: 0, sinDomicilio: 0, yaEstaban: 0 };
  for (const place of places || []) {
    if (place && delivery(place) === 'no') { stats.sinDomicilio++; continue; }
    const row = toProspect(place, city);
    if (!row) { stats.sinCelular++; continue; }
    if (known.has(row.phone)) { stats.yaEstaban++; continue; }
    known.add(row.phone);
    rows.push(row);
  }
  let created = 0;
  let skipped = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const r = await client.importProspects(rows.slice(i, i + 50));
    if (!r.success) return { success: false, error: r.error, created, stats };
    created += r.data.created || 0;
    skipped += r.data.skipped || 0;
  }
  return { success: true, created, skipped, stats, conDomicilio: rows.filter((r) => /domicilio: sí/.test(r.priorityReason)).length };
}

function formatSummary(r, city) {
  if (!r.success) return `⚠️ Heladerías (${city}): ${r.error}`;
  const s = r.stats;
  return `🍦 Heladerías con domicilio en ${city}: ${r.created} nuevas en el CRM (${r.conDomicilio} con domicilio confirmado en Google Maps).\n` +
    `Encontradas ${s.encontrados} · sin celular ${s.sinCelular} · sin domicilio ${s.sinDomicilio} · ya estaban ${s.yaEstaban + (r.skipped || 0)}.\n` +
    'Jarvis las pone primero en el plan de negocios nuevos.';
}

module.exports = { fetchPlaces, importHeladerias, toProspect, delivery, mobile, digits, formatSummary, DEFAULT_SEARCHES, APIFY_ACTOR };
