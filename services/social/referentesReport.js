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

const DIAS_ENTRE_REPORTES = 6;

/**
 * true si el último reporte salió hace menos de 6 días. Evita que salga cada vez que PM2 arranca la tarea (por
 * ejemplo en cada actualización de AGentVents): el 24 dic 2026 salió un jueves y dos veces en el mismo resumen.
 */
function yaSalioEstaSemana(ultima, ahora = new Date()) {
  const t = ultima ? new Date(ultima).getTime() : NaN;
  if (!Number.isFinite(t)) return false;
  return ahora.getTime() - t < DIAS_ENTRE_REPORTES * 24 * 60 * 60 * 1000;
}

/** Aviso corto cuando no se pudo leer ninguna red: dice qué falta y nada más, sin datos inventados ni listas vacías. */
function avisoSinDatos(fallas) {
  return [
    '📊 Referentes: esta semana no pude leer ninguna red, así que no hay reporte.',
    ...fallas.map((f) => `• ${f}`),
    'TikTok sigue apagado: solo se lee con Apify, que es de pago, y espera tu sí.'
  ].join('\n');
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
  const fallas = [];
  const llaveUsada = llave ? (llave.nombre === 'YOUTUBE_API_KEY' ? 'la llave YOUTUBE_API_KEY' : `la llave ${llave.nombre} (la de la voz; no hay YOUTUBE_API_KEY)`) : '';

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
    fallas.push(`Instagram: ${ig.error}`);
  }

  if (!llave) {
    const motivo = 'falta YOUTUBE_API_KEY (una llave de API de Google Cloud con YouTube Data API v3 activada) en el .env.';
    partes.push(`▶️ YouTube no se pudo leer: ${motivo}`);
    fallas.push(`YouTube: ${motivo}`);
  } else {
    let r;
    let errorYt;
    try {
      r = await sondear(canalesYt, { key: llave.llave, fetchImpl: deps.fetchImpl });
      ytOk = r.canales.some((c) => !c.error);
      if (!ytOk) errorYt = (r.canales.find((c) => c.error) || {}).error || 'no devolvió datos';
    } catch (error) {
      errorYt = error.message;
    }
    if (ytOk) {
      partes.push(formatProbe(r).replace('🔭 Competencia en YouTube (prueba)', '▶️ YouTube'));
    } else {
      // Sin ningún canal leído no se listan "temas que no tocan": saldrían todos sin haber leído nada.
      const motivo = `Google rechazó ${llaveUsada} (${errorYt}). Hace falta una llave con YouTube Data API v3 activada.`;
      partes.push(`▶️ YouTube no se pudo leer: ${motivo}`);
      fallas.push(`YouTube: ${motivo}`);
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
    // Si YouTube ya falló, el motivo es el mismo (misma llave): no se repite en el aviso.
    if (!fallas.some((f) => f.startsWith('YouTube'))) fallas.push(`Búsqueda en YouTube: ${nicho.error}`);
  }

  partes.push('🎵 TikTok: apagado. Solo se puede leer con Apify, que es de pago, y espera tu sí.');
  const ok = igOk || ytOk || nichoOk;
  return { ok, texto: ok ? partes.join('\n\n') : avisoSinDatos(fallas), fallas, tenant, llaveYoutube: llave && llave.nombre, cuentasIg, canalesYt, palabras, nuevas };
}

module.exports = { buildReferentesReport, lista, llaveYoutube, yaSalioEstaSemana, avisoSinDatos, DIAS_ENTRE_REPORTES, cuentasNuevas, IG_POR_DEFECTO, YOUTUBE_POR_DEFECTO, BUSQUEDAS_POR_DEFECTO };
