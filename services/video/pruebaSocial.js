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

/**
 * Tarjeta del dato real para el video (ADR-053): si una frase del guion dice uno de los números del caso, devuelve
 * cuándo mostrar la tarjeta, el número, qué contó y de dónde sale. null si el guion no trae ningún dato real.
 * La tarjeta dura `segundos` (3,5 por defecto) sin pasarse del final del video.
 */
function pruebaEnCues(cues, durationS, { caso = casoPrincipal(), segundos = 3.5 } = {}) {
  const periodos = [
    { datos: caso.ultimos7Dias, cuando: 'en una semana' },
    { datos: caso.ayer, cuando: 'en un solo día' }
  ];
  for (const cue of cues || []) {
    const numeros = String(cue.text || '').match(/\d+/g) || [];
    const periodo = periodos.find((p) => numeros.includes(String(p.datos.mensajes)));
    if (!periodo) continue;
    const fin = Math.min(cue.start + segundos, durationS > 0 ? durationS : cue.start + segundos);
    return {
      start: cue.start,
      end: Math.round(fin * 100) / 100,
      numero: String(periodo.datos.mensajes),
      detalle: `mensajes en ${periodo.datos.chats} chats ${periodo.cuando}`,
      fuente: [`Fuente: ${caso.fuente}`, caso.comoSeNombra.charAt(0).toUpperCase() + caso.comoSeNombra.slice(1)]
    };
  }
  return null;
}

module.exports = { CASOS, casoPrincipal, frasePruebaSocial, numerosPermitidos, datoParaPrompt, pruebaEnCues };
