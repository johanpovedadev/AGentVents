require('dotenv').config();

const nodeFs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('../services/cliArgs');
const estudio = require('../services/social/estudioVirales');

/**
 * Estudio semanal de virales del nicho (módulo 2, docs/requisitos-contenido.md). Uso:
 *   node scripts/estudioVirales.js --tenant 1 [--dias 14] [--telegram] [--sin-archivo]
 * Solo lee la base (social.viral_video): no llama a ninguna red ni gasta IA. Guarda el estudio completo en
 * data/estudios/AAAA-MM-DD.md y, con --telegram, manda el resumen a Jarvis.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const fs = deps.fs || nodeFs;
  const tenantId = a.tenant || process.env.SOCIAL_TENANT_ID;
  const dias = Number(a.dias) > 0 ? Number(a.dias) : estudio.DIAS_DEFECTO;
  const r = await (deps.estudioVirales || estudio.estudioVirales)({ tenantId, dias }, deps);
  let archivo = null;
  if (r.success && !a['sin-archivo']) {
    const dir = deps.dir || path.join(__dirname, '..', 'data', 'estudios');
    fs.mkdirSync(dir, { recursive: true });
    archivo = path.join(dir, `${r.data.fecha}.md`);
    fs.writeFileSync(archivo, estudio.markdownEstudio(r));
  }
  const texto = estudio.formatEstudio(r) + (archivo ? `\n📄 Estudio completo: ${archivo}` : '');
  return { ok: r.success, texto, archivo, resultado: r };
}

if (require.main === module) {
  main()
    .then(async (r) => {
      console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await require('../services/notifier').broadcast(r.texto);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en el estudio de virales: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main };
