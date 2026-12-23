require('dotenv').config();

const { correrReporte } = require('../services/blog/blogAgent');

/**
 * Reporte semanal del blog (jueves 5:50 a. m. en Oracle, PM2). Uso: node scripts/blogReporte.js [--telegram]
 * Solo lee Search Console, AdSense y Blogger. Si Google no está autorizado, lo dice y sale sin error.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const r = await correrReporte(deps);
  const texto = r.ok ? r.texto : `📊 Reporte del blog: ${r.motivo}`;
  console.log(texto);
  if (argv.includes('--telegram')) await (deps.notifier || require('../services/notifier')).broadcast(texto);
  return r;
}

if (require.main === module) {
  main().catch((e) => { console.error(`Reporte del blog: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
