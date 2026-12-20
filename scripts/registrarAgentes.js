require('dotenv').config();

const { catalogo, guardarCatalogo } = require('../services/oficina/catalogo');

/**
 * Escribe el catálogo de agentes (nombre, puesto y horario de PM2) en social.agente para la pantalla "Oficina" de
 * Lion Platform (ADR-025). Lo corre el instalador de Oracle después de las migraciones. Uso: node scripts/registrarAgentes.js
 */
async function main(deps = {}) {
  const db = deps.db || require('../services/social/db');
  const n = await guardarCatalogo(db, deps.lista || catalogo());
  return `Catálogo de la oficina: ${n} agentes registrados.`;
}

if (require.main === module) {
  main()
    .then((t) => console.log(t))
    .catch((error) => { console.error(`Error al registrar los agentes: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main };
