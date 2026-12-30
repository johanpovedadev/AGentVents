require('dotenv').config();

const { vuelta } = require('../services/publisher/ganadores');

/**
 * Reels de prueba ganadores (ADR-070). Uso:
 *   node scripts/ganadores.js [--telegram]   mide, guarda los ganadores y avisa en Jarvis (según GANADORES_REELS)
 * GANADORES_REELS: apagado (por defecto), avisar o publicar. Ver services/publisher/ganadores.js.
 */
async function main(argv = process.argv.slice(2), { correr = vuelta, avisar = (t) => require('../services/notifier').urgente(t) } = {}) {
  let r;
  try {
    r = await correr();
  } catch (error) {
    r = { success: false, texto: `⚠️ El buscador de reels ganadores no pudo correr: ${error.message}`, avisar: true };
  }
  if (r.avisar && argv.includes('--telegram')) await avisar(r.texto);
  return r;
}

if (require.main === module) {
  main().then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; });
}

module.exports = { main };
