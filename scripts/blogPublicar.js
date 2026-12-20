require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { publicarBorrador } = require('../services/blog/blogAgent');

/**
 * Publica un borrador del agente del blog. Solo se corre cuando Johan dice "sí" (no tiene tarea programada).
 * Uso: node scripts/blogPublicar.js --borrador <id del borrador>
 * Si el borrador es una actualización, se copia sobre la entrada original y el borrador se borra.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  if (!a.borrador || a.borrador === true) return 'Falta --borrador <id>. El id sale en el mensaje del agente del blog.';
  const r = await publicarBorrador({ ...deps, borradorId: String(a.borrador) });
  return r.ok ? `Publicado: ${r.url}` : r.motivo;
}

if (require.main === module) {
  main().then((t) => console.log(t)).catch((e) => { console.error(`Publicar blog: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
