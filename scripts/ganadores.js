require('dotenv').config();

const { vuelta, confirmarSubido } = require('../services/publisher/ganadores');

/**
 * Reels de prueba ganadores (ADR-070). Uso:
 *   node scripts/ganadores.js [--telegram]   mide, guarda los ganadores y avisa en Jarvis (según GANADORES_REELS)
 *   node scripts/ganadores.js --subi "llegó 30" [--telegram]
 *       Johan confirma que ya compartió ese reel en Instagram: se sube a GANADORES_REDES (TikTok borrador, Short de
 *       YouTube privado y, si la pones, Facebook). Busca por el nombre o por palabras del gancho.
 * GANADORES_REELS: apagado (por defecto), avisar o publicar. Ver services/publisher/ganadores.js.
 */
async function main(argv = process.argv.slice(2), { correr = vuelta, subi = confirmarSubido, avisar = (t) => require('../services/notifier').urgente(t) } = {}) {
  let r;
  const i = argv.indexOf('--subi');
  try {
    if (i >= 0) {
      r = await subi(argv.slice(i + 1).filter((a) => !a.startsWith('--')).join(' '));
      r.avisar = true;
    } else {
      r = await correr();
    }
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
