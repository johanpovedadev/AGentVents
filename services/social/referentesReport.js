const { findVirals, formatVirals } = require('./viralFinder');
const { probeCompetitors, formatProbe } = require('./competitorProbe');

/**
 * Reporte semanal de referentes (20 dic 2026). Johan: "yo no ponerme a analizar video por video, sino que se haga
 * automático y que me llegue el reporte".
 *
 * En fácil: una vez por semana mira las cuentas que Johan toma de ejemplo (por defecto Dan Martell y Alex Hormozi),
 * busca cuáles de sus videos recientes pegaron mucho más de lo normal PARA ESA MISMA CUENTA, dice por qué (gancho,
 * tema, formato) y cómo adaptarlo al agente de citas, y le manda todo en un solo mensaje a Jarvis.
 *
 * Técnico (todo gratis, solo APIs oficiales):
 *   - Instagram: el buscador de virales con fuente `instagram` (Business Discovery, ADR-014). Guarda los ganadores en
 *     social.viral_video y los ganchos en el banco de ganchos (ADR-016), como cualquier búsqueda.
 *   - YouTube: la prueba de competencia (competitorProbe): suscriptores, cada cuánto publican, sus 3 videos con más
 *     vistas y los temas del dueño de pyme que no tocan. ~3 unidades de cuota por canal.
 *   - Otras cuentas del nicho (20 dic 2026, Johan: "que vaya buscando en esas cuentas y en todas las cuentas"):
 *     el buscador de virales con fuente `youtube` busca Shorts por palabras del nicho (REFERENTES_BUSQUEDAS) en
 *     CUALQUIER canal, no solo en los referentes, y el reporte lista los creadores nuevos que pegaron para que
 *     Johan decida si los agrega. ~100 unidades de cuota por palabra (4 palabras ≈ 430 de 10.000 diarias).
 *     Instagram no permite esto gratis: su búsqueda por hashtag no da vistas ni autor (ADR-013), así que en
 *     Instagram se leen solo las cuentas de la lista.
 *   - TikTok: NO se lee. La única vía es Apify, que es de pago (ADR-009); se activa solo con el sí de Johan.
 *   - Cuentas: REFERENTES_IG y REFERENTES_YOUTUBE en el .env (separadas por coma) o los valores por defecto.
 *   - Si una red falla, las demás igual salen en el mensaje.
 *   - Tenant: el que se pase (el script pasa tu negocio "Lion", services/negocioPropio.js), o SOCIAL_TENANT_ID, o 1
 *     solo si se llama sin nada. Ojo: el 1 es Mundo Helados (20 dic 2026).
 *   - Llave de YouTube: YOUTUBE_API_KEY o, si no está, GOOGLE_API_KEY o la llave de Google de la voz
 *     (GOOGLE_TTS_API_KEY), que es del mismo proyecto de Google Cloud. Si esa llave no tiene permiso para YouTube
 *     Data API, YouTube responde con el motivo y el mensaje lo muestra.
 */
// Fede Caball (@fedecaball) se sumó el 23 dic 2026 a pedido de Johan: creador de reels y contenido en español.
// En YouTube no se suma porque no confirmamos su canal.
const IG_POR_DEFECTO = ['danmartell', 'hormozi', 'fedecaball'];
const YOUTUBE_POR_DEFECTO = ['@DanMartell', '@AlexHormozi'];
const BUSQUEDAS_POR_DEFECTO = ['agendar citas whatsapp', 'conseguir clientes negocio', 'automatizar whatsapp negocio', 'clientes estudio de pilates'];
const TOP_POR_DEFECTO = 5;

function normalizarCuenta(c) {
  return String(c || '').replace(/^@/, '').toLowerCase();
}

/** Creadores que pegaron en la búsqueda abierta y que todavía no están en la lista de referentes. */
function cuentasNuevas(ganadores, conocidas) {
  const ya = new Set(conocidas.map(normalizarCuenta));
  const nuevas = [];
  for (const v of ganadores || []) {
    const h = v.author && v.author.handle;
    if (h && !ya.has(normalizarCuenta(h)) && !nuevas.includes(h)) nuevas.push(h);
  }
  return nuevas;
}

/** La llave de API de Google que sirve para YouTube y de dónde salió (null si no hay ninguna). */
function llaveYoutube(env) {
  for (const nombre of ['YOUTUBE_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_TTS_API_KEY']) {
    const v = String(env[nombre] || '').trim();
    if (v) return { llave: v, nombre };
  }
  return null;
}

function lista(valor, porDefecto) {
  const items = String(valor || '').split(',').map((s) => s.trim()).filter(Boolean);
  return items.length ? items : porDefecto;
}

/** Arma el texto del reporte. `deps` permite probarlo sin red (pruebas con datos simulados). */
async function buildReferentesReport({ tenantId, igCuentas, ytCanales, busquedas, top = TOP_POR_DEFECTO } = {}, deps = {}) {
  const env = deps.env || process.env;
  const tenant = tenantId || env.SOCIAL_TENANT_ID || '1';
  const llave = llaveYoutube(env);
  // Los conectores de YouTube leen YOUTUBE_API_KEY: si la llave salió de otra variable, se la pasamos así.
  if (llave && !String(env.YOUTUBE_API_KEY || '').trim()) env.YOUTUBE_API_KEY = llave.llave;
  const buscar = deps.findVirals || findVirals;
  const sondear = deps.probeCompetitors || probeCompetitors;
  const cuentasIg = igCuentas && igCuentas.length ? igCuentas : lista(env.REFERENTES_IG, IG_POR_DEFECTO);
  const canalesYt = ytCanales && ytCanales.length ? ytCanales : lista(env.REFERENTES_YOUTUBE, YOUTUBE_POR_DEFECTO);
  const palabras = busquedas && busquedas.length ? busquedas : lista(env.REFERENTES_BUSQUEDAS, BUSQUEDAS_POR_DEFECTO);

  const partes = [`📊 Reporte semanal de referentes: ${cuentasIg.map((c) => `@${c.replace(/^@/, '')}`).join(', ')}`];
  let igOk = false;
  let ytOk = false;
  let nichoOk = false;

  let ig;
  try {
    ig = await buscar({ tenantId: tenant, fuente: 'instagram', cuentas: cuentasIg, top });
  } catch (error) {
    ig = { success: false, error: error.message };
  }
  if (ig.success) {
    igOk = true;
    partes.push(formatVirals(ig));
  } else {
    partes.push(`📸 Instagram no se pudo leer: ${ig.error}`);
  }

  if (!llave) {
    partes.push('▶️ YouTube no se pudo leer: falta YOUTUBE_API_KEY (una llave de API de Google Cloud con YouTube Data API v3 activada) en el .env.');
  } else {
    try {
      const r = await sondear(canalesYt, { key: llave.llave, fetchImpl: deps.fetchImpl });
      ytOk = r.canales.some((c) => !c.error);
      partes.push(formatProbe(r).replace('🔭 Competencia en YouTube (prueba)', '▶️ YouTube'));
    } catch (error) {
      partes.push(`▶️ YouTube no se pudo leer: ${error.message}${llave.nombre === 'YOUTUBE_API_KEY' ? '' : ` (usé ${llave.nombre}; si no tiene permiso para YouTube, crea YOUTUBE_API_KEY)`}`);
    }
  }

  let nuevas = [];
  let nicho;
  try {
    nicho = await buscar({ tenantId: tenant, fuente: 'youtube', terms: palabras, top });
  } catch (error) {
    nicho = { success: false, error: error.message };
  }
  if (nicho.success) {
    nichoOk = true;
    nuevas = cuentasNuevas(nicho.data.ganadores, [...cuentasIg, ...canalesYt]);
    partes.push(`🔎 Otras cuentas del nicho (cualquier canal de YouTube)\n${formatVirals(nicho)}`);
    if (nuevas.length) partes.push(`🆕 Cuentas nuevas que pegaron esta semana: ${nuevas.map((h) => `@${normalizarCuenta(h)}`).join(', ')}. Si te sirven, agrégalas a la lista de referentes.`);
  } else {
    partes.push(`🔎 Otras cuentas del nicho no se pudieron buscar: ${nicho.error}`);
  }

  partes.push('🎵 TikTok: apagado. Solo se puede leer con Apify, que es de pago, y espera tu sí.');
  return { ok: igOk || ytOk || nichoOk, texto: partes.join('\n\n'), tenant, llaveYoutube: llave && llave.nombre, cuentasIg, canalesYt, palabras, nuevas };
}

module.exports = { buildReferentesReport, lista, llaveYoutube, cuentasNuevas, IG_POR_DEFECTO, YOUTUBE_POR_DEFECTO, BUSQUEDAS_POR_DEFECTO };
