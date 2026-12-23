require('dotenv').config();

const { correrAgente, formatAgente } = require('../services/blog/blogAgent');

/**
 * Agente del blog (viernes 6:10 a. m. en Oracle, PM2). Uso: node scripts/blogAgente.js [--telegram]
 * Deja UN borrador en Blogger con la actualización recomendada. Nunca publica.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const r = await correrAgente(deps);
  const texto = formatAgente(r);
  console.log(texto);
  if (argv.includes('--telegram')) await (deps.notifier || require('../services/notifier')).broadcast(texto);
  return r;
}

if (require.main === module) {
  main().catch((e) => { console.error(`Agente del blog: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
