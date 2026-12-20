/**
 * Bandeja de publicaciones desde la línea de comandos (la usa Jarvis por lion-ctl.sh). Siempre responde UN JSON.
 *   node scripts/publicar.js lista
 *   node scripts/publicar.js publicar <archivo> [instagram,facebook,linkedin]
 *   node scripts/publicar.js descartar <archivo>
 *
 * Lotes del salón de pruebas (ADR-028): en la lista salen como UNA tarjeta. "publicar" de cualquier pieza del lote
 * aprueba el lote entero (el salón lo sube en su siguiente vuelta) y "descartar" lo descarta entero. Así Jarvis no
 * cambia: el mismo ✅ y el mismo ❌ de siempre.
 */
require('dotenv').config();

const queue = require('../services/publisher/queue');
const { publishQueued } = require('../services/publisher/publishQueued');
const salon = require('../services/salon/salon');

function dbOpcional() {
  return process.env.DATABASE_URL ? require('../services/social/db') : null;
}

async function main(argv = process.argv.slice(2), deps = {}) {
  const [orden, archivo, redes] = argv;
  const d = deps.d || queue.dirs();
  if (orden === 'lista') return { ok: true, pendientes: salon.agruparLotes(queue.list(d)) };
  const item = archivo ? queue.get(archivo, d) : null;
  const lote = item && item.lote ? Number(item.lote.experimento) : null;
  if (orden === 'publicar') {
    if (lote) {
      const r = await salon.aprobarLote(lote, { d, db: 'db' in deps ? deps.db : dbOpcional() });
      return { ok: r.success, archivo, lote, mensaje: r.mensaje, error: r.error };
    }
    const r = await (deps.publishQueued || publishQueued)(archivo, redes ? redes.split(',') : null);
    return { ok: r.success, ...r };
  }
  if (orden === 'descartar') {
    if (lote) {
      const r = await salon.descartarLote(lote, { d, db: 'db' in deps ? deps.db : dbOpcional() });
      return { ok: r.success, archivo, lote, mensaje: `🗑️ Lote #${lote} descartado (${r.descartadas} versiones).` };
    }
    return { ok: queue.reject(archivo, d), archivo };
  }
  return { ok: false, error: 'orden no permitida (lista | publicar | descartar)' };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(JSON.stringify(r)); if (!r.ok) process.exitCode = 1; })
    .catch((e) => { console.log(JSON.stringify({ ok: false, error: e.message })); process.exitCode = 1; })
    .finally(() => { const db = dbOpcional(); if (db) db.close(); });
}

module.exports = { main };
