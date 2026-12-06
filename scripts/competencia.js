/**
 * Prueba de competencia (la pide Jarvis con /competencia; no queda programada). Responde UN JSON con el informe en
 * texto listo para Telegram.
 *   node scripts/competencia.js [@canal|UC...|"Nombre del canal"] ...
 * Sin canales usa COMPETENCIA_YOUTUBE (separados por coma) o la lista de prueba del 6 dic 2026.
 */
require('dotenv').config();

const { probeCompetitors, formatProbe } = require('../services/social/competitorProbe');

const PRUEBA = ['@ErikTaverasT', 'Rubin Automatizaciones IA', 'Alvaro Lazarus', 'UC-XKbY5BSzWZCIjH8mkXJlw'];

async function main(argv = process.argv.slice(2), env = process.env) {
  if (!env.YOUTUBE_API_KEY) return { ok: false, error: 'Falta YOUTUBE_API_KEY.' };
  const refs = argv.length ? argv : (env.COMPETENCIA_YOUTUBE ? env.COMPETENCIA_YOUTUBE.split(',').map((s) => s.trim()).filter(Boolean) : PRUEBA);
  const r = await probeCompetitors(refs, { key: env.YOUTUBE_API_KEY });
  return { ok: r.canales.some((c) => !c.error), texto: formatProbe(r), ...r };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(JSON.stringify(r)); if (!r.ok) process.exitCode = 1; })
    .catch((e) => { console.log(JSON.stringify({ ok: false, error: e.message })); process.exitCode = 1; });
}

module.exports = { main, PRUEBA };
