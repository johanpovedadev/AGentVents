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
 *   - TikTok: NO se lee. La única vía es Apify, que es de pago (ADR-009); se activa solo con el sí de Johan.
 *   - Cuentas: REFERENTES_IG y REFERENTES_YOUTUBE en el .env (separadas por coma) o los valores por defecto.
 *   - Si una red falla, las demás igual salen en el mensaje.
 */
const IG_POR_DEFECTO = ['danmartell', 'hormozi'];
const YOUTUBE_POR_DEFECTO = ['@DanMartell', '@AlexHormozi'];
const TOP_POR_DEFECTO = 5;

function lista(valor, porDefecto) {
  const items = String(valor || '').split(',').map((s) => s.trim()).filter(Boolean);
  return items.length ? items : porDefecto;
}

/** Arma el texto del reporte. `deps` permite probarlo sin red (pruebas con datos simulados). */
async function buildReferentesReport({ tenantId, igCuentas, ytCanales, top = TOP_POR_DEFECTO } = {}, deps = {}) {
  const env = deps.env || process.env;
  const buscar = deps.findVirals || findVirals;
  const sondear = deps.probeCompetitors || probeCompetitors;
  const cuentasIg = igCuentas && igCuentas.length ? igCuentas : lista(env.REFERENTES_IG, IG_POR_DEFECTO);
  const canalesYt = ytCanales && ytCanales.length ? ytCanales : lista(env.REFERENTES_YOUTUBE, YOUTUBE_POR_DEFECTO);

  const partes = [`📊 Reporte semanal de referentes: ${cuentasIg.map((c) => `@${c.replace(/^@/, '')}`).join(', ')}`];
  let igOk = false;
  let ytOk = false;

  let ig;
  try {
    ig = await buscar({ tenantId, fuente: 'instagram', cuentas: cuentasIg, top });
  } catch (error) {
    ig = { success: false, error: error.message };
  }
  if (ig.success) {
    igOk = true;
    partes.push(formatVirals(ig));
  } else {
    partes.push(`📸 Instagram no se pudo leer: ${ig.error}`);
  }

  if (!env.YOUTUBE_API_KEY) {
    partes.push('▶️ YouTube no se pudo leer: falta YOUTUBE_API_KEY.');
  } else {
    try {
      const r = await sondear(canalesYt, { key: env.YOUTUBE_API_KEY, fetchImpl: deps.fetchImpl });
      ytOk = r.canales.some((c) => !c.error);
      partes.push(formatProbe(r).replace('🔭 Competencia en YouTube (prueba)', '▶️ YouTube'));
    } catch (error) {
      partes.push(`▶️ YouTube no se pudo leer: ${error.message}`);
    }
  }

  partes.push('🎵 TikTok: apagado. Solo se puede leer con Apify, que es de pago, y espera tu sí.');
  return { ok: igOk || ytOk, texto: partes.join('\n\n'), cuentasIg, canalesYt };
}

module.exports = { buildReferentesReport, lista, IG_POR_DEFECTO, YOUTUBE_POR_DEFECTO };
