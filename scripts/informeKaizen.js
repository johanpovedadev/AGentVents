require('dotenv').config();

const nodeFs = require('node:fs');
const { parseArgs } = require('../services/cliArgs');
const { armarInforme, cargarDelServidor, guardarInforme } = require('../services/social/informeKaizen');
const registro = require('../services/social/registroExperimentos');

/**
 * Informe Kaizen de los reels (ADR-071 y ADR-072). Uso:
 *   node scripts/informeKaizen.js [--telegram] [--guardar]   en el servidor: mide en vivo tus reels de prueba (los que
 *                                                            subió la agenda) y tus publicaciones normales
 *   node scripts/informeKaizen.js --capturas archivo.json    con números de capturas (archivo fuera del repo)
 *   node scripts/informeKaizen.js --anotar E2 --lado prueba --reel "tiza-en-visto" --valor 3   anota un experimento
 * --guardar escribe el informe en data/informes (se borra a los 30 días) y los veredictos en data/kaizen/registro.json.
 * Las cifras nunca van al repo. No publica nada ni gasta IA.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const env = deps.env || process.env;
  const fs = deps.fs || nodeFs;
  const archivo = deps.archivoRegistro || registro.ARCHIVO;
  let datos = registro.cargar({ archivo, fs, ...(deps.ejemplo ? { ejemplo: deps.ejemplo } : {}) });
  const ahora = deps.ahora || Date.now();

  if (a.anotar) {
    datos = registro.anotar(datos, String(a.anotar), { lado: a.lado, reel: a.reel === true ? null : a.reel, valor: a.valor });
    registro.guardar(datos, { archivo, fs });
    return { success: true, texto: `Anotado en ${a.anotar}.` };
  }

  let reels = [];
  let normales = [];
  let virales = [];
  let audiencia = null;
  const avisos = [];
  if (a.capturas) {
    const c = JSON.parse(fs.readFileSync(String(a.capturas), 'utf8'));
    reels = c.reels || [];
    normales = c.normales || [];
    virales = c.virales || [];
    audiencia = c.audiencia || null;
  } else {
    const r = await (deps.cargarDelServidor || cargarDelServidor)({ env, fs, ahora });
    reels = r.reels;
    normales = r.normales;
    if (r.errores && r.errores.length) avisos.push(`⚠️ No pude medir ${r.errores.length} reel(s): ${r.errores.slice(0, 3).join(', ')}.`);
    const tenantId = a.tenant || env.SOCIAL_TENANT_ID;
    const db = deps.db !== undefined ? deps.db : (tenantId && env.DATABASE_URL ? require('../services/social/db') : null);
    if (db && tenantId) {
      try {
        virales = (await require('../services/social/informeKaizen').cargarDesdeBase(db, tenantId, { dias: 1, ahora })).virales;
      } catch (_) { virales = []; }
    }
    try {
      audiencia = await (deps.fetchAudiencia || require('../services/social/connectors/instagram').fetchAudiencia)();
    } catch (_) { audiencia = null; }
  }

  const zona = env.IG_HORA_EN_LINEA_ZONA !== undefined ? Number(env.IG_HORA_EN_LINEA_ZONA) : undefined;
  const r = armarInforme({ reels, normales, virales, experimentos: datos.experimentos, audiencia, ahora, zonaFuenteH: Number.isFinite(zona) ? zona : undefined });
  const texto = [r.texto, ...avisos].join('\n');
  if (a.guardar) {
    registro.guardar({ ...datos, experimentos: r.experimentos }, { archivo, fs });
    (deps.guardarInforme || guardarInforme)(texto, { fs, ahora });
  }
  if (a.telegram) await (deps.avisar || ((t) => require('../services/notifier').broadcast(t)))(texto);
  return { success: true, texto };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; })
    .catch((error) => { console.error(`Error en el informe Kaizen: ${error.message}`); process.exitCode = 1; })
    .finally(() => { try { require('../services/social/db').close(); } catch (_) { /* sin base */ } });
}

module.exports = { main };
