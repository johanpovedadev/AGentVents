require('dotenv').config();

const nodeFs = require('node:fs');
const { parseArgs } = require('../services/cliArgs');
const verificador = require('../services/video/verificadorDatos');
const { leerVersiones } = require('./juezCiego');

/**
 * Verificador de datos de un guion (30 dic 2026, ADR-068). Uso:
 *   node scripts/verificarDatos.js --texto "Según un estudio, el 40 % de las citas se pierden."
 *   node scripts/verificarDatos.js --archivo versiones.json        (las mismas versiones que lee el juez ciego)
 *   node scripts/verificarDatos.js --reels tiza-llego-tarde,miedos-bots   (reels ya armados en contenido/)
 *   node scripts/verificarDatos.js --banco                         (lista los datos comprobados que hay)
 *
 * En fácil: antes del juez, este comando te dice frase por frase qué dato tiene fuente (✅) y cuál no (❌). Un ❌ se
 * arregla de dos formas: se quita la frase, o alguien lee la fuente y agrega el dato a contenido/datos-comprobados.json.
 * No usa IA ni internet.
 */
function listarBanco(datos) {
  return [`${datos.length} datos comprobados:`, ...datos.map((d) => `- ${d.id}: ${d.dice} (fuente: ${d.fuente}${d.comprobado ? `, comprobado ${d.comprobado}` : ''})`)].join('\n');
}

async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const datos = deps.datos || verificador.cargarBanco({ fs: deps.fs || nodeFs });
  if (a.banco) return { ok: true, texto: listarBanco(datos) };
  const versiones = typeof a.texto === 'string'
    ? [{ titular: '', texto: a.texto }]
    : leerVersiones(a, { ...deps, argv });
  let sinFuente = 0;
  const bloques = versiones.map((v, i) => {
    const r = verificador.verificar(v, { datos });
    sinFuente += r.sinFuente.length;
    const nombre = v.nombre || (versiones.length > 1 ? `Versión ${i + 1}` : 'Guion');
    return `${nombre}${v.titular ? ` ("${v.titular}")` : ''}:\n${verificador.informe(r)}`;
  });
  const pie = sinFuente
    ? `\n⚠️ ${sinFuente} ${sinFuente === 1 ? 'frase' : 'frases'} sin fuente: quítala o pide que se compruebe y se agregue a contenido/datos-comprobados.json.`
    : '\n✅ Todo dato tiene su fuente.';
  return { ok: sinFuente === 0, sinFuente, texto: `${bloques.join('\n\n')}${pie}` };
}

if (require.main === module) {
  main()
    .then((r) => { console.log(r.texto); if (!r.ok) process.exitCode = 2; })
    .catch((error) => { console.error(`Error en el verificador: ${error.message}`); process.exitCode = 1; });
}

module.exports = { main, listarBanco };
