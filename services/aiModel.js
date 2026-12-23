/**
 * Modelo de Gemini del agente, en UN solo lugar (dic 2026).
 *
 * Antes se usaba "gemini-flash-latest" ("el último que saque Google"): cambia de modelo y de precio sin aviso, y en
 * dic 2026 apuntaba a modelos unas 3 veces más caros que Flash-Lite, con el precio duplicándose el 1 ene 2027.
 * Fijo a Flash-Lite; se cambia con GEMINI_MODEL si una tarea necesita uno más fuerte.
 */
const DEFAULT_MODEL = 'gemini-3.1-flash-lite';

function geminiModel(env = process.env) {
  return String(env.GEMINI_MODEL || DEFAULT_MODEL).trim();
}

module.exports = { geminiModel, DEFAULT_MODEL };
