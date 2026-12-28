const fs = require('node:fs');
const path = require('node:path');
const { setEnv } = require('./activarComentarios');

/**
 * Guarda UNA llave en el .env sin mostrarla. La llama scripts/windows/poner_llave_youtube.bat.
 *
 * En fácil: recibe la llave en un sobre cerrado, la mete en la caja fuerte y solo dice "guardada".
 * Técnico: el valor entra por la entrada estándar (nunca por argumentos, que quedan en el historial) y solo acepta los
 * nombres de PERMITIDAS. Uso: <valor por stdin> | node scripts/guardarLlave.js YOUTUBE_API_KEY
 */
const PERMITIDAS = { YOUTUBE_API_KEY: /^AIza[\w-]{35}$/ };

function guardar(nombre, crudo, { envPath = path.join(__dirname, '..', '.env') } = {}) {
  const forma = PERMITIDAS[nombre];
  if (!forma) return { ok: false, texto: `No guardo "${nombre}". Solo: ${Object.keys(PERMITIDAS).join(', ')}.` };
  const valor = String(crudo || '').replace(/^\uFEFF/, '').trim();
  if (!forma.test(valor)) return { ok: false, texto: `Eso no parece una ${nombre} (empieza por AIza y tiene 39 caracteres). No guardé nada.` };
  const antes = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  fs.writeFileSync(envPath, setEnv(antes, nombre, valor), { mode: 0o600 });
  return { ok: true, texto: `${nombre} guardada (no se muestra).` };
}

if (require.main === module) {
  const r = guardar(process.argv[2], fs.readFileSync(0, 'utf8'));
  console.log(r.texto);
  if (!r.ok) process.exitCode = 1;
}

module.exports = { guardar, PERMITIDAS };
