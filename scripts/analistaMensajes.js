require('dotenv').config();

/**
 * Analista de los mensajes de ventas (21 dic 2026). Lee el CRM de Lion Platform, mira qué primeros mensajes tuvieron
 * respuesta de una persona y cuáles no, y arma las estadísticas y el patrón. Guarda los mensajes que sí funcionaron en
 * data/ventas_patron.json para que el plan de la mañana escriba los nuevos guiándose por ellos. No manda nada a nadie
 * por WhatsApp.
 *
 * Uso: node scripts/analistaMensajes.js                  (imprime el informe)
 *      node scripts/analistaMensajes.js --telegram       (además lo manda a Jarvis)
 *      node scripts/analistaMensajes.js --desde 2026-11-01
 * En Oracle lo lanza PM2 los lunes 8:15 (deploy/oracle/ecosystem.oracle.config.js), después del informe de ventas.
 */
const lionPlatformClient = require('../services/lionPlatformClient');
const A = require('../services/analistaMensajes');
const { juezGemini } = require('../services/respuestaReal');
const { geminiWriter } = require('../services/followUpPlan');

function valor(argv, nombre) {
  const i = argv.indexOf(nombre);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(argv = process.argv.slice(2), deps = {}) {
  const client = deps.client || lionPlatformClient;
  const a = await A.analizar(client, { juez: deps.juez !== undefined ? deps.juez : juezGemini(), desde: valor(argv, '--desde') });
  if (!a.success) {
    console.error(`El analista de mensajes no pudo leer el CRM: ${a.error}`);
    return { code: 1, a };
  }
  const lecturaIa = await A.lecturaPatron(a, deps.writer !== undefined ? deps.writer : geminiWriter());
  const texto = A.formatInforme(a, { lecturaIa });
  console.log(texto);
  try { (deps.guardar || A.guardarPatron)(a); } catch (e) { console.error(`No se pudo guardar el patrón: ${e.message}`); }
  if (argv.includes('--telegram')) await (deps.notify || ((t) => require('../services/notifier').broadcast(t)))(texto);
  return { code: 0, a, texto };
}

if (require.main === module) {
  main().then((r) => { process.exitCode = r.code; }).catch((e) => { console.error(`Error en el analista de mensajes: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
