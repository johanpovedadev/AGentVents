const { cargarFicha } = require('./ficha');

/**
 * Agente de branding: guarda la ficha del personaje y la aplica a cada guion y video.
 *
 * En fácil: es el "director de marca" del león. Antes de que la IA escriba, le explica quién es el león y cómo
 * habla. Cuando el guion vuelve, lo revisa como un corrector: ¿promete cosas que no puede cumplir?, ¿mete afán
 * falso?, ¿habla técnico?, ¿cierra con GUÍA? Y al final le pone la firma del león y el texto para la publicación.
 *
 * Técnico: funciones puras sobre la ficha (`promptDeMarca`, `revisarGuion`, `aplicarMarca`) y una fábrica
 * `agenteBranding` que carga la ficha una vez. No llama a ninguna IA ni gasta nada: la IA está en guion.js y solo
 * con ALLOW_REAL_AI=1.
 */

/** Texto que va al inicio del prompt del guionista para que la IA escriba como el personaje. */
function promptDeMarca(ficha) {
  const nunca = ficha.nunca.map((n) => n.regla).join('; ');
  return [
    `Eres ${ficha.nombre}, ${ficha.apodo}.`,
    ficha.historia,
    `Tu forma de ser: ${ficha.rasgos.join('; ')}.`,
    `Cómo hablas: ${ficha.voz.join('; ')}.`,
    `Frases tuyas que puedes usar de vez en cuando: ${ficha.frases.join(' | ')}.`,
    `Nunca: ${nunca}.`,
    `El video cambia de toma cada ${ficha.visual.segundosPorToma || 3} segundos: escribe frases cortas que acompañen ese ritmo.`
  ].join(' ');
}

// Palabras que muestran que habla él (con tildes, por eso no sirve \b).
const PRIMERA_PERSONA = /(^|[^\p{L}])(yo|me|mi|mis|conmigo|armé|instalo|acompaño|viví|llevo|tengo)(?![\p{L}])/iu;

/** Revisa un guion contra la ficha. Devuelve { ok, problemas: [texto] }. */
function revisarGuion(guion, ficha) {
  const titular = String((guion && guion.titular) || '');
  const texto = String((guion && guion.texto) || '');
  const todo = `${titular} ${texto}`;
  const problemas = [];
  for (const n of ficha.nunca) {
    const hallado = todo.match(new RegExp(n.patron, 'i'));
    if (hallado) problemas.push(`${n.regla} ("${hallado[0]}")`);
  }
  if (!/GUÍA/.test(texto)) problemas.push('no cierra invitando a escribir GUÍA');
  if (!PRIMERA_PERSONA.test(texto)) {
    problemas.push('no habla en primera persona');
  }
  return { ok: problemas.length === 0, problemas };
}

/** Descripción para la publicación: titular, firma del personaje y cierre. */
function descripcionPublicacion(guion, ficha) {
  return [String(guion.titular || '').trim(), '', `${ficha.firma} — ${ficha.nombre}, ${ficha.apodo}`, ficha.cta].join('\n');
}

/** Deja el guion listo con la marca: personaje, firma, descripción y resultado de la revisión. */
function aplicarMarca(guion, ficha) {
  const revision = revisarGuion(guion, ficha);
  return {
    ...guion,
    personaje: ficha.nombre,
    personajeCarpeta: ficha.visual.carpeta,
    segundosPorToma: ficha.visual.segundosPorToma || 3,
    firma: ficha.firma,
    descripcion: descripcionPublicacion(guion, ficha),
    revision
  };
}

/** El agente con la ficha ya cargada (la de Johan si existe, si no la base). */
function agenteBranding({ ficha, env, fs } = {}) {
  const cargada = ficha ? { ficha, fuente: 'dada', aviso: null } : cargarFicha({ env, fs });
  return {
    ficha: cargada.ficha,
    fuente: cargada.fuente,
    aviso: cargada.aviso,
    prompt: () => promptDeMarca(cargada.ficha),
    revisar: (guion) => revisarGuion(guion, cargada.ficha),
    aplicar: (guion) => aplicarMarca(guion, cargada.ficha)
  };
}

/** La ficha en texto para leerla en la consola o en Telegram. */
function formatFicha(ficha) {
  const lista = (xs) => xs.map((x) => `  • ${x}`).join('\n');
  return [
    `🦁 ${ficha.nombre}, ${ficha.apodo}`,
    `Saludo: ${ficha.saludo}   Firma: ${ficha.firma}`,
    '',
    `Historia: ${ficha.historia}`,
    '',
    'Rasgos:', lista(ficha.rasgos),
    'Cómo habla:', lista(ficha.voz),
    'Frases:', lista(ficha.frases),
    'Nunca:', lista(ficha.nunca.map((n) => `${n.regla}: ${n.porQue}`)),
    '',
    `Cómo se ve: ${ficha.visual.descripcion}`,
    `Ritmo: cambia de toma cada ${ficha.visual.segundosPorToma || 3} segundos.`,
    ...(ficha.conexion ? ['Cómo conecta con los dueños de negocio:', lista(ficha.conexion)] : []),
    ...(ficha.series ? ['Series:', lista(ficha.series.map((s) => `${s.nombre}: ${s.idea}`))] : []),
    ...(ficha.nombreOpciones ? ['', `Nombres para escoger: ${ficha.nombreOpciones.join(', ')}`] : [])
  ].join('\n');
}

module.exports = { agenteBranding, promptDeMarca, revisarGuion, aplicarMarca, descripcionPublicacion, formatFicha };
