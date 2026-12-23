require('dotenv').config();

const nodeFs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('../services/cliArgs');
const diseccion = require('../services/video/diseccion');
const horarios = require('../services/social/horarios');

/**
 * Disecciona un video de redes paso a paso y, si se pide, dice tus mejores horarios (ADR-036). Uso:
 *   node scripts/diseccionarVideo.js --archivo data/referentes/reel.mp4 [--telegram]
 *   node scripts/diseccionarVideo.js --youtube https://www.youtube.com/shorts/XXXX
 *   node scripts/diseccionarVideo.js --horarios --tenant 1 [--telegram]
 * Sin ALLOW_REAL_AI=1 solo mide con FFmpeg (gratis); con la IA prendida Gemini mira el video y explica cómo se hizo.
 * Guarda el informe y los cuadros en data/disecciones/<nombre>/ (git lo ignora). Nunca publica nada.
 */

function nombreSeguro(texto) {
  return String(texto).replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9_-]+/g, '_').slice(-60) || 'video';
}

async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const fs = deps.fs || nodeFs;
  const partes = [];
  let ok = true;
  let carpeta = null;

  if (a.archivo || a.youtube) {
    const archivo = typeof a.archivo === 'string' ? path.resolve(a.archivo) : null;
    const youtubeUrl = typeof a.youtube === 'string' ? a.youtube : null;
    carpeta = path.join(deps.dir || path.join(__dirname, '..', 'data', 'disecciones'), nombreSeguro(archivo ? path.basename(archivo, path.extname(archivo)) : youtubeUrl));
    const r = await (deps.diseccionar || diseccion.diseccionar)({ archivo, youtubeUrl, dirCuadros: archivo && !a['sin-cuadros'] ? path.join(carpeta, 'cuadros') : null }, deps);
    const md = diseccion.informe(r);
    if (r.success) {
      fs.mkdirSync(carpeta, { recursive: true });
      fs.writeFileSync(path.join(carpeta, 'diseccion.md'), md);
      fs.writeFileSync(path.join(carpeta, 'diseccion.json'), JSON.stringify(r.data, null, 2));
      partes.push(md, `📄 Guardado en ${carpeta}`);
    } else {
      ok = false;
      partes.push(md);
    }
  }

  if (a.horarios) {
    const tenantId = a.tenant || process.env.SOCIAL_TENANT_ID;
    const h = await (deps.mejoresHorarios || horarios.mejoresHorarios)({ tenantId }, deps);
    if (!h.success) ok = false;
    partes.push(horarios.formatHorarios(h));
  }

  if (!partes.length) {
    return { ok: false, texto: 'Dime qué hacer: --archivo <video>, --youtube <enlace> o --horarios --tenant <id>.' };
  }
  return { ok, texto: partes.join('\n\n'), carpeta };
}

if (require.main === module) {
  main()
    .then(async (r) => {
      console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await require('../services/notifier').broadcast(r.texto);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en la disección: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main, nombreSeguro };
