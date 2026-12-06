/**
 * Bandeja de publicaciones desde la línea de comandos (la usa Jarvis por lion-ctl.sh). Siempre responde UN JSON.
 *   node scripts/publicar.js lista
 *   node scripts/publicar.js publicar <archivo> [instagram,facebook,linkedin]
 *   node scripts/publicar.js descartar <archivo>
 */
require('dotenv').config();

const queue = require('../services/publisher/queue');
const { publishQueued } = require('../services/publisher/publishQueued');

async function main(argv = process.argv.slice(2)) {
  const [orden, archivo, redes] = argv;
  if (orden === 'lista') return { ok: true, pendientes: queue.list() };
  if (orden === 'publicar') {
    const r = await publishQueued(archivo, redes ? redes.split(',') : null);
    return { ok: r.success, ...r };
  }
  if (orden === 'descartar') return { ok: queue.reject(archivo), archivo };
  return { ok: false, error: 'orden no permitida (lista | publicar | descartar)' };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(JSON.stringify(r)); if (!r.ok) process.exitCode = 1; })
    .catch((e) => { console.log(JSON.stringify({ ok: false, error: e.message })); process.exitCode = 1; });
}

module.exports = { main };
