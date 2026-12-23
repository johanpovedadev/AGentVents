/**
 * Lee opciones de la línea de comandos estilo `--clave valor` y banderas `--bandera` (sin valor = true).
 * Las opciones que se repiten (p. ej. dos `--buscar`) se juntan en una lista.
 */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    const value = next === undefined || next.startsWith('--') ? true : next;
    if (value !== true) i += 1;
    if (out[key] === undefined) out[key] = value;
    else out[key] = [].concat(out[key], value);
  }
  return out;
}

/** Siempre una lista: acepta "a,b" y opciones repetidas. */
function list(value) {
  if (value === undefined || value === true) return [];
  return [].concat(value).flatMap((v) => String(v).split(',')).map((v) => v.trim()).filter(Boolean);
}

module.exports = { parseArgs, list };
