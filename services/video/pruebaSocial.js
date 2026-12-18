/**
 * Prueba social real para los guiones: lo que el agente de citas ya hizo en un negocio de verdad.
 *
 * En fácil: los números que el león puede decir porque son ciertos. Salen del informe diario que el agente le
 * manda al estudio de pilates (captura que Johan compartió el 18 dic 2026). La IA no puede inventar cifras: solo
 * puede usar estas, tal cual.
 *
 * Privacidad: aquí no van teléfonos ni nombres de clientes del estudio, y el nombre del estudio no sale en los
 * videos hasta que la dueña dé permiso (plan de contenido, sección 7). Por eso el guion dice "un estudio de pilates".
 *
 * Técnico: datos fijos versionados; `numerosPermitidos` alimenta la validación de guiones (lista blanca).
 */

const CASOS = [
  {
    id: 'estudio-pilates',
    comoSeNombra: 'un estudio de pilates en Bogotá',
    fuente: 'informe diario del agente, 18 dic 2026',
    ultimos7Dias: { mensajes: 96, chats: 15 },
    ayer: { mensajes: 41, chats: 10 }
  }
];

function casoPrincipal() {
  return CASOS[0];
}

/** Frase lista para un guion, en primera persona de Johan. */
function frasePruebaSocial(caso = casoPrincipal()) {
  return `El agente que instalé en ${caso.comoSeNombra} contestó ${caso.ultimos7Dias.mensajes} mensajes en ${caso.ultimos7Dias.chats} chats en una semana.`;
}

/** Los únicos números que un guion puede traer. */
function numerosPermitidos(casos = CASOS) {
  const nums = new Set();
  for (const c of casos) {
    for (const periodo of [c.ultimos7Dias, c.ayer]) {
      nums.add(String(periodo.mensajes));
      nums.add(String(periodo.chats));
    }
  }
  return nums;
}

/** Texto del dato para el prompt de la IA. */
function datoParaPrompt(caso = casoPrincipal()) {
  return `Dato real que puedes usar tal cual (no cambies los números ni nombres el negocio): en ${caso.comoSeNombra} `
    + `el agente contestó ${caso.ultimos7Dias.mensajes} mensajes en ${caso.ultimos7Dias.chats} chats en los últimos 7 días, `
    + `y ${caso.ayer.mensajes} mensajes en ${caso.ayer.chats} chats en un solo día.`;
}

module.exports = { CASOS, casoPrincipal, frasePruebaSocial, numerosPermitidos, datoParaPrompt };
