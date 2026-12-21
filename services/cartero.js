/**
 * Cliente del cartero de avisos (21 dic 2026; el cartero vive en saas-bot, bot-wasap/cartero.js).
 *
 * En fácil: antes cada tarea de AGentVents le escribía a Johan directo por Telegram. Ahora, si CARTERO_URL está
 * puesto, la tarea le entrega el aviso al cartero, que manda lo urgente ya y junta el resto en dos resúmenes al día
 * (6:15 a. m. y 6:30 p. m.), sin repetidos. Si el cartero no contesta, el aviso sale directo como antes: nada se pierde.
 *
 * Técnico: cliente HTTP con respaldo (fallback). Apagado por defecto: sin CARTERO_URL, nada cambia.
 *
 * Prioridades: 'urgente' (alguien espera o hay algo que aprobar hoy), 'critico' (algo caído), 'resumen' (lo demás).
 * El agente sale del nombre de la tarea en PM2 (agentvents-analista → analista) o de CARTERO_AGENTE.
 */

const TIMEOUT_MS = 5000;

function agenteDe(env = process.env) {
  if (env.CARTERO_AGENTE) return env.CARTERO_AGENTE;
  const pm2 = String(env.name || '').replace(/^agentvents-/, '');
  return pm2 || 'agentvents';
}

/**
 * @returns {Promise<{ via: 'cartero'|'no', resultado?: string }>}  'no' = no pasó por el cartero (va directo).
 */
async function entregar(texto, { prioridad = 'resumen', agente, clave, env = process.env, fetchImpl = typeof fetch === 'function' ? fetch : null } = {}) {
  const url = String(env.CARTERO_URL || '').replace(/\/+$/, '');
  if (!url || !fetchImpl) return { via: 'no' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${url}/aviso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(env.CARTERO_TOKEN ? { 'X-Cartero': env.CARTERO_TOKEN } : {}) },
      body: JSON.stringify({ agente: agente || agenteDe(env), prioridad, texto: String(texto || ''), ...(clave ? { clave } : {}) }),
      signal: ctl.signal
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.ok) return { via: 'cartero', resultado: data.resultado };
  } catch (_) {
    // el cartero no contestó: el aviso va directo
  } finally {
    clearTimeout(timer);
  }
  return { via: 'no' };
}

module.exports = { entregar, agenteDe };
