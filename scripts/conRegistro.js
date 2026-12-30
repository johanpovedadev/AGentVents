require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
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

/**
 * PM2 no sabe registrar una tarea sin prenderla: el instalador la prende y la para enseguida. En ese ratico un publicador
 * alcanzaba a gastar un intento, o a publicar fuera de hora (30 dic 2026). El instalador deja esta marca mientras registra
 * y aquí no se trabaja. Si la marca quedó olvidada (más de 5 minutos), no cuenta.
 */
const MARCA = path.join(__dirname, '..', '.registrando');
function registrando(marca = MARCA, ahora = Date.now()) {
  try { return ahora - fs.statSync(marca).mtimeMs < 5 * 60 * 1000; } catch (_) { return false; }
}

if (require.main === module && registrando()) {
  console.log('El instalador está registrando las tareas: esta corre a su hora.');
} else if (require.main === module) {
  const db = require('../services/social/db');
  Promise.resolve()
    .then(() => correrConRegistro(leerArgs(process.argv.slice(2)), { db }))
    .then((r) => { if (!r.success) process.exitCode = 1; })
    .catch((error) => { console.error(error.message); process.exitCode = 1; })
    .finally(() => db.close());
}

module.exports = { leerArgs, registrando };
