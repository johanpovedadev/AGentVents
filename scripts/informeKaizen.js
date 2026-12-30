require('dotenv').config();

const nodeFs = require('node:fs');
const { parseArgs } = require('../services/cliArgs');
const { armarInforme, cargarDesdeBase } = require('../services/social/informeKaizen');
const registro = require('../services/social/registroExperimentos');

/**
 * Informe Kaizen de los reels (ADR-071). Uso:
 *   node scripts/informeKaizen.js --capturas contenido/experimentos/capturas-2026-12-30.json   con números de capturas
 *   node scripts/informeKaizen.js [--tenant 1] [--dias 7] [--telegram]                         con la base y la API (Oracle)
 *   node scripts/informeKaizen.js --anotar E2 --lado prueba --reel "tiza-en-visto" --valor 3   anota un experimento
 *   --guardar escribe en el registro los veredictos recalculados.
 * No publica nada ni gasta IA. La hora de los seguidores y quién te sigue salen de la Graph API si hay llaves.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const env = deps.env || process.env;
  const fs = deps.fs || nodeFs;
  const archivo = deps.archivoRegistro || registro.ARCHIVO;
  let datos = registro.cargar({ archivo, fs });

  if (a.anotar) {
    datos = registro.anotar(datos, String(a.anotar), { lado: a.lado, reel: a.reel === true ? null : a.reel, valor: a.valor });
    registro.guardar(datos, { archivo, fs });
    return { success: true, texto: `Anotado en ${a.anotar}.` };
  }

  let reels = [];
  let virales = [];
  let audiencia = null;
  if (a.capturas) {
    const c = JSON.parse(fs.readFileSync(String(a.capturas), 'utf8'));
    reels = c.reels || [];
    virales = c.virales || [];
    audiencia = c.audiencia || null;
  } else {
    const tenantId = a.tenant || env.SOCIAL_TENANT_ID;
    const db = deps.db !== undefined ? deps.db : (tenantId && env.DATABASE_URL ? require('../services/social/db') : null);
    if (!db || !tenantId) return { success: false, texto: '⚠️ Informe Kaizen: falta la base (DATABASE_URL y SOCIAL_TENANT_ID) o usa --capturas.' };
    ({ reels, virales } = await cargarDesdeBase(db, tenantId, { dias: Number(a.dias) || 7 }));
    try {
      audiencia = await (deps.fetchAudiencia || require('../services/social/connectors/instagram').fetchAudiencia)();
    } catch (_) { audiencia = null; }
  }

  const zona = env.IG_HORA_EN_LINEA_ZONA !== undefined ? Number(env.IG_HORA_EN_LINEA_ZONA) : undefined;
  const r = armarInforme({ reels, virales, experimentos: datos.experimentos, audiencia, ahora: deps.ahora || Date.now(), zonaFuenteH: Number.isFinite(zona) ? zona : undefined });
  if (a.guardar) registro.guardar({ ...datos, experimentos: r.experimentos }, { archivo, fs });
  if (a.telegram) await (deps.avisar || ((t) => require('../services/notifier').broadcast(t)))(r.texto);
  return { success: true, texto: r.texto };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; })
    .catch((error) => { console.error(`Error en el informe Kaizen: ${error.message}`); process.exitCode = 1; })
    .finally(() => { try { require('../services/social/db').close(); } catch (_) { /* sin base */ } });
}

module.exports = { main };
