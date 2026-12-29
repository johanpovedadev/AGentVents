const { cargarFicha } = require('./ficha');

/**
 * Agente de branding: guarda la ficha del personaje y la aplica a cada guion y video.
 *
 * En fácil: es el "director de marca" del león. Antes de que la IA escriba, le explica quién es el león y cómo
 * habla. Cuando el guion vuelve, lo revisa como un corrector: ¿promete cosas que no puede cumplir?, ¿mete afán
 * falso?, ¿habla técnico?, ¿cierra con "síguenos y comenta CITAS"? Y al final le pone la firma del león y el texto para la publicación.
 *
 * Técnico: funciones puras sobre la ficha (`promptDeMarca`, `revisarGuion`, `aplicarMarca`) y una fábrica
 * `agenteBranding` que carga la ficha una vez. No llama a ninguna IA ni gasta nada: la IA está en guion.js y solo
 * con ALLOW_REAL_AI=1.
 */

/** Día de la semana en Bogotá (UTC-5, sin horario de verano). */
function diaBogota(date) {
  return new Date(date.getTime() - 5 * 3600 * 1000).getUTCDay();
}

/** El cliente objetivo al que le habla el video de hoy (según la rotación de la ficha), o null si no hay avatares. */
function avatarDelDia(ficha, date = new Date()) {
  const avatares = ficha.avatares || [];
  if (avatares.length === 0) return null;
  const id = ficha.rotacion && ficha.rotacion[diaBogota(date)];
  return avatares.find((a) => a.id === id) || avatares[0];
}

/** Texto que va en el prompt del guionista para que la IA escriba como el personaje y para el cliente del día. */
function promptDeMarca(ficha, avatar = null) {
  const nunca = ficha.nunca.map((n) => n.regla).join('; ');
  return [
    `Eres ${ficha.nombre}, ${ficha.apodo}.`,
    ficha.historia,
    `Tu forma de ser: ${ficha.rasgos.join('; ')}.`,
    `Cómo hablas: ${ficha.voz.join('; ')}.`,
    `Frases tuyas que puedes usar de vez en cuando: ${ficha.frases.join(' | ')}.`,
    `Nunca: ${nunca}.`,
    `El video cambia de toma cada ${ficha.visual.segundosPorToma || 3} segundos: escribe frases cortas que acompañen ese ritmo.`,
    ...(ficha.metodosVenta ? [`Para vender usa, sin exagerar: ${ficha.metodosVenta.map((m) => `${m.nombre} (${m.como})`).join('; ')}.`] : []),
    ...(avatar ? [`Este video le habla solo a: ${avatar.quien}. Su problema: ${avatar.dolor}. Lo que le ofreces: ${avatar.producto}.`] : [])
  ].join(' ');
}

// Palabras que muestran que habla él (con tildes, por eso no sirve \b).
const PRIMERA_PERSONA = /(^|[^\p{L}])(yo|me|mi|mis|conmigo|armé|instalé|instalo|acompaño|viví|vi|llevo|tengo|trabajo|soy|estoy|conozco|muestro)(?![\p{L}])/iu;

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
  if (!/\bCITAS\b/.test(texto)) problemas.push('no cierra invitando a comentar CITAS');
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
function aplicarMarca(guion, ficha, avatar = null) {
  const revision = revisarGuion(guion, ficha);
  return {
    ...guion,
    clienteObjetivo: avatar ? avatar.id : null,
    personaje: ficha.nombre,
    personajeCarpeta: ficha.visual.carpeta,
    segundosPorToma: ficha.visual.segundosPorToma || 3,
    firma: ficha.firma,
    descripcion: descripcionPublicacion(guion, ficha),
    revision
  };
}

/** El agente con la ficha ya cargada (la de Johan si existe, si no la base). */
function agenteBranding({ ficha, env, fs, date = new Date() } = {}) {
  const cargada = ficha ? { ficha, fuente: 'dada', aviso: null } : cargarFicha({ env, fs });
  const avatar = avatarDelDia(cargada.ficha, date);
  return {
    ficha: cargada.ficha,
    fuente: cargada.fuente,
    aviso: cargada.aviso,
    avatar,
    prompt: () => promptDeMarca(cargada.ficha, avatar),
    revisar: (guion) => revisarGuion(guion, cargada.ficha),
    aplicar: (guion) => aplicarMarca(guion, cargada.ficha, avatar)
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
    ...(ficha.avatares ? ['A quién le vende:', lista(ficha.avatares.map((a) => `${a.id}: ${a.quien}. Le duele: ${a.dolor}. Le ofrece: ${a.producto}.`))] : []),
    `Cómo se ve: ${ficha.visual.descripcion}`,
    ...(ficha.vozTTS ? [`Voz: ${ficha.vozTTS.nombre} (${ficha.vozTTS.porQue}). Otras: ${ficha.vozTTS.alternativas.join(', ')}.`] : []),
    ...(ficha.metodosVenta ? ['Métodos de venta:', lista(ficha.metodosVenta.map((m) => `${m.nombre} (${m.fuente}, evidencia ${m.evidencia}): ${m.como}`))] : []),
    `Ritmo: cambia de toma cada ${ficha.visual.segundosPorToma || 3} segundos.`,
    ...(ficha.conexion ? ['Cómo conecta con los dueños de negocio:', lista(ficha.conexion)] : []),
    ...(ficha.series ? ['Series:', lista(ficha.series.map((s) => `${s.nombre}: ${s.idea}`))] : [])
  ].join('\n');
}

module.exports = { agenteBranding, avatarDelDia, promptDeMarca, revisarGuion, aplicarMarca, descripcionPublicacion, formatFicha };
