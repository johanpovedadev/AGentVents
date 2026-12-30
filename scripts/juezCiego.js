require('dotenv').config();

const nodeFs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('../services/cliArgs');
const juez = require('../services/video/juezCiego');
const verificador = require('../services/video/verificadorDatos');

/**
 * Juez ciego para guiones escritos a mano, como los reels de tiza (29 dic 2026, ADR-066). Uso:
 *   node scripts/juezCiego.js --archivo versiones.json   (o el archivo como primer argumento; lista de 2 a 4 versiones: { titular, texto, tomas?, duracionS? })
 *   node scripts/juezCiego.js --reels tiza-llego-tarde,la-escena   (reels ya armados, por su nombre en contenido/)
 *   --ia   usa también a Gemini (solo con ALLOW_REAL_AI=1, JUEZ_IA=1 y GEMINI_API_KEY; si no, juzga con reglas)
 *   --sin-verificar   no revisa los datos (por defecto, una versión con un dato sin fuente queda fuera, ADR-068)
 *
 * En fácil: antes de animar un reel, escribes 3 o 4 versiones del guion en un archivo y este comando te dice cuál
 * gana y por qué se cayeron las otras. Solo la ganadora se anima. Sin --ia no gasta nada.
 * `tomas` es la lista de escenas: [{ "s": 2.8, "mueve": true }, { "s": 5, "leer": true }] ("leer" = el mensaje para copiar).
 */
const CARPETAS = ['voz', 'proximos', 'descartados', 'programados'].map((c) => path.join(__dirname, '..', 'contenido', c));

/** Un reel ya armado como versión: el gancho es el titular y la voz (archivo .voz.json) el texto y la duración. */
function versionDeReel(nombre, { fs = nodeFs, carpetas = CARPETAS } = {}) {
  const dir = carpetas.find((c) => fs.existsSync(path.join(c, `${nombre}.voz.json`)));
  if (!dir) throw new Error(`no encontré ${nombre}.voz.json en contenido/`);
  const segmentos = JSON.parse(fs.readFileSync(path.join(dir, `${nombre}.voz.json`), 'utf8'));
  const gancho = path.join(dir, `${nombre}.gancho`);
  const titular = fs.existsSync(gancho) ? fs.readFileSync(gancho, 'utf8').split('\n')[0].trim() : String(segmentos[0].voz || '');
  return { nombre, titular, texto: segmentos.map((x) => x.voz).join(' '), duracionS: Number(segmentos[segmentos.length - 1].fin) };
}

function leerVersiones(a, { fs = nodeFs, carpetas, argv = [] } = {}) {
  if (a.reels) return String(a.reels).split(',').map((n) => n.trim()).filter(Boolean).map((n) => versionDeReel(n, { fs, carpetas }));
  const archivo = typeof a.archivo === 'string' ? a.archivo : (argv[0] && !argv[0].startsWith('--') ? argv[0] : null);
  if (!archivo) throw new Error('falta el archivo de versiones o --reels');
  const json = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  return Array.isArray(json) ? json : (json.versiones || []);
}

function formatTabla(r, versiones) {
  const nombre = (t) => versiones[t.version - 1].nombre || `versión ${t.version}`;
  const lineas = [juez.lineaJuez(r), ''];
  for (const t of r.tabla) {
    const estado = t.descalificada ? `❌ fuera: ${t.motivos.join(', ')}` : `${t.puntaje}/100`;
    lineas.push(`${t.letra}. ${nombre(t)}: ${estado}${t.notas.length ? ` (${t.notas.join('; ')})` : ''}`);
  }
  lineas.push('', `Ganadora: ${r.ganador.titular}`);
  if (!r.aprobado) lineas.push('⚠️ Ninguna llega al mínimo: reescribe antes de animar.');
  return lineas.join('\n');
}

async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const env = deps.env || process.env;
  const versiones = leerVersiones(a, { ...deps, argv });
  const elJuez = deps.juez || (a.ia && juez.juezIaActivo(env) ? juez.juezGemini({ apiKey: env.GEMINI_API_KEY }) : juez.juezReglas);
  const verificar = a['sin-verificar'] ? null : (v) => verificador.verificar(v, deps.datos ? { datos: deps.datos } : {});
  const r = await juez.juzgarCiego(versiones, { juez: elJuez, azar: deps.azar, verificar });
  const avisos = [];
  if (versiones.length > juez.MAX_VERSIONES) avisos.push(`⚠️ Llegaron ${versiones.length} versiones; el juez mira solo las primeras ${juez.MAX_VERSIONES}.`);
  if (a.ia && !juez.juezIaActivo(env)) avisos.push('⚠️ --ia sin ALLOW_REAL_AI=1, JUEZ_IA=1 y GEMINI_API_KEY: juzgué solo con reglas.');
  if (r.aviso) avisos.push(`⚠️ ${r.aviso}`);
  return { ok: true, resultado: r, texto: [formatTabla(r, versiones), ...avisos].join('\n') };
}

if (require.main === module) {
  main()
    .then((r) => console.log(r.texto))
    .catch((error) => { console.error(`Error en el juez ciego: ${error.message}`); process.exitCode = 1; });
}

module.exports = { main, versionDeReel, leerVersiones, formatTabla };
