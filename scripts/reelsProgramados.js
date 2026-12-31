require('dotenv').config();

const { vuelta } = require('../services/publisher/reelsProgramados');

/**
 * Sube el reel de prueba que toca a esta hora según contenido/programados/plan.json (ADR-065). Uso:
 *   node scripts/reelsProgramados.js [--telegram]   sube el que toca y avisa en Jarvis
 *   node scripts/reelsProgramados.js --simular      solo dice cuál tocaría; no publica nada
 * Pausa: REELS_PROGRAMADOS_AUTO=0 en el .env.
 */
async function main(argv = process.argv.slice(2), { correr = vuelta, avisar = (t) => require('../services/notifier').urgente(t) } = {}) {
  let r;
  try {
    r = await correr({ simular: argv.includes('--simular') });
  } catch (error) {
    r = { success: false, texto: `⚠️ Los reels programados no pudieron correr: ${error.message}`, avisar: true };
  }
  if (r.avisar && argv.includes('--telegram')) await avisar(r.texto);
  return r;
}

if (require.main === module) {
  main().then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; });
}

module.exports = { main };
