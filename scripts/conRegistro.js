require('dotenv').config();

const { correrConRegistro } = require('../services/oficina/envoltura');

/**
 * Corre una tarea de PM2 anotando su corrida para la pantalla "Oficina" de Lion Platform (ADR-026). Uso:
 *   node scripts/conRegistro.js <job> [--solo-estado] <script> [args...]
 * Ejemplo: node scripts/conRegistro.js blog-reporte scripts/blogReporte.js --telegram
 */
function leerArgs(argv) {
  const [job, ...resto] = argv;
  const soloEstado = resto[0] === '--solo-estado';
  const [script, ...args] = soloEstado ? resto.slice(1) : resto;
  if (!job || !script) throw new Error('Uso: node scripts/conRegistro.js <job> [--solo-estado] <script> [args...]');
  return { job, script, args, modo: soloEstado ? 'estado' : 'salida' };
}

if (require.main === module) {
  const db = require('../services/social/db');
  Promise.resolve()
    .then(() => correrConRegistro(leerArgs(process.argv.slice(2)), { db }))
    .then((r) => { if (!r.success) process.exitCode = 1; })
    .catch((error) => { console.error(error.message); process.exitCode = 1; })
    .finally(() => db.close());
}

module.exports = { leerArgs };
