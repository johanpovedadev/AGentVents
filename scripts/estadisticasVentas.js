require('dotenv').config();

/**
 * Reporte de qué mensajes de ventas funcionan, a pedido (21 dic 2026). El plan de las 6 a. m. ya lo corre solo y lo
 * manda a Jarvis los lunes; este script es para verlo cuando quieras.
 * Uso: node scripts/estadisticasVentas.js            (lo imprime)
 *      node scripts/estadisticasVentas.js --telegram (además lo manda a Jarvis)
 */
const lionPlatformClient = require('../services/lionPlatformClient');
const notifier = require('../services/notifier');
const { analizarVentas } = require('../services/ventasAprendizaje');
const { juezGemini } = require('../services/respuestaReal');
const { geminiWriter, todayBogota } = require('../services/followUpPlan');

async function main(argv = process.argv.slice(2), deps = {}) {
  const r = await analizarVentas(deps.client || lionPlatformClient, {
    today: todayBogota(), juez: deps.juez !== undefined ? deps.juez : juezGemini(), writer: deps.writer !== undefined ? deps.writer : geminiWriter(),
    store: deps.store, cache: deps.cache
  });
  if (!r.success) { console.error(`No pude analizar: ${r.error}`); return 1; }
  console.log(r.data);
  if (argv.includes('--telegram')) await (deps.notify || ((t) => notifier.broadcast(t)))(r.data);
  return 0;
}

if (require.main === module) {
  main().then((code) => { process.exitCode = code; }).catch((e) => { console.error(`Error inesperado: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
