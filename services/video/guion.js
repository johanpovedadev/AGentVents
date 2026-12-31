const { geminiModel } = require('../aiModel');
const { cargarPersonalidad } = require('./personalidad');
const { agenteBranding } = require('../branding/agenteBranding');
const pruebaSocial = require('./pruebaSocial');
const lecciones = require('./lecciones');
const juezCiego = require('./juezCiego');
const verificadorDatos = require('./verificadorDatos');

/**
 * Guionista del video del día: convierte un video viral (y su explicación) en el titular y el texto que dice el
 * león o tu avatar.
 *
 * En fácil: el buscador dice "este video pegó porque habla de clientes que faltan, en formato POV". El guionista
 * escribe un video NUEVO sobre ese mismo tema para tu agente de citas, corto (unos 15 a 20 segundos leído) y con
 * el cierre "síguenos para aprender más y comenta CITAS" (regla de Johan desde el 29 dic 2026). No copia el video de otro: toma la idea, no las palabras.
 *
 * Técnico: `guionSimulado` son plantillas por tema (pruebas y modo sin IA). `geminiGuionista` pide JSON a Gemini
 * solo con ALLOW_REAL_AI=1. Regla del ecosistema: la IA no inventa cifras. Los únicos números permitidos son los de
 * la prueba social real (pruebaSocial.js); un guion con cualquier otro número se rechaza y se usa la plantilla.
 * Con el banco de ganchos (ADR-016) el titular toma el TIPO de gancho que más rinde (pregunta, error común, POV...).
 * Desde el 21 dic 2026 también lee las lecciones de los videos ya medidos (lecciones.js, ADR-030): no usa un tipo de
 * gancho que una lección dijo evitar (la historia en primera persona) y la IA recibe esas lecciones en el prompt.
 */

// 29 dic 2026, Johan: en todos los videos, que nos sigan para aprender más y que comenten CITAS.
const CTA = 'Síguenos para aprender más y comenta CITAS.';
const MAX_PALABRAS = 50;

// Plantillas en la voz de Johan (el león habla como él: cercano, en primera persona, desde su experiencia).
const PLANTILLAS = {
  'agenda y citas': {
    titular: '¿Tu agenda depende de que contestes a tiempo?',
    texto: `Mientras atiendes, te escriben para pedir cita y nadie contesta. ${pruebaSocial.frasePruebaSocial()} Muestra los horarios libres y deja la cita lista.`
  },
  'contestar WhatsApp': {
    titular: '¿Cuántas citas pierdes por contestar tarde?',
    texto: `Si contestas el WhatsApp a las nueve de la noche, ese cliente ya agendó con otro. ${pruebaSocial.frasePruebaSocial()} Responde al instante, de día y de noche.`
  },
  'clientes que faltan': {
    titular: 'El cliente que no llega también cuesta',
    texto: 'Un cupo vacío es plata que no vuelve. Mi agente le recuerda la cita a tu cliente el día antes, y si no puede venir, le ofrece otro horario. Tú solo atiendes.'
  },
  'trabajar solo': {
    titular: '¿Atiendes, cobras y contestas tú solo?',
    texto: 'Yo también trabajo solo, y sé lo que es no dar abasto. No necesitas una recepcionista: mi agente contesta el WhatsApp y agenda mientras tú te enfocas en tu cliente.'
  },
  'día a día del negocio': {
    titular: 'Así se ve un día sin perseguir mensajes',
    texto: 'Desde donde esté, incluso viajando, el negocio sigue agendando. Abres en la mañana y las citas ya están confirmadas. Eso hace el agente que instalo en tu WhatsApp.'
  }
};
// Etapa "atraer" del embudo (ADR-030): tutorial práctico que se aplica hoy. Son opciones reales de WhatsApp Business
// (Herramientas para la empresa: mensaje de bienvenida, mensaje de ausencia y respuestas rápidas; ver el banco de datos
// comprobados). Sin cifras.
// Desde el 30 dic 2026 (ADR-071) hay varios y se turnan por día: el mismo tutorial salió una y otra vez con el mismo
// texto y esos reels de prueba se quedaron entre 0 y 4 vistas. Cada uno trae `escena` (el primer cuadro, máximo 4
// palabras, de la dueña) y una frase en primera persona en el cuerpo, que es lo que pide la ficha de Lion.
const TUTORIALES = [
  {
    escena: '¿Tu WhatsApp trabaja hoy?',
    titular: 'Configura esto hoy en tu WhatsApp Business',
    texto: 'Entra a Herramientas para la empresa. Primero, mensaje de bienvenida con tus servicios. Segundo, mensaje de ausencia para la noche. Tercero, respuestas rápidas con tus horarios. Yo lo dejo así en cada negocio. Hazlo hoy.'
  },
  {
    escena: 'Te escriben de noche',
    titular: '¿Te escriben cuando ya cerraste?',
    texto: 'Entra a Herramientas para la empresa y activa el mensaje de ausencia para la noche. Pon tu horario y di que mañana temprano le confirmas su cita. Yo lo dejo así en los negocios que acompaño: nadie se queda en visto.'
  },
  {
    escena: '¿Otra vez lo mismo?',
    titular: '¿Escribes lo mismo todo el día?',
    texto: 'Entra a Herramientas para la empresa y crea respuestas rápidas: una con tus horarios, otra con tu dirección y otra para confirmar la cita. Luego escribes la barra y la eliges. Yo tengo tres y ya no escribo lo mismo.'
  },
  {
    escena: 'Cliente nuevo te escribe',
    titular: '¿Qué lee tu cliente nuevo primero?',
    texto: 'Entra a Herramientas para la empresa y activa el mensaje de bienvenida. Saluda, di qué servicios tienes y pregúntale qué día le sirve. Yo lo escribo corto, como hablas tú, y el cliente ya llega pensando en su cita.'
  }
];
const PLANTILLA_TUTORIAL = TUTORIALES[0];
const DIA_MS = 24 * 3600 * 1000;

/** El tutorial que toca ese día: se turnan por día para no repetir el mismo reel (ADR-071). */
function tutorialDelDia(fecha = new Date()) {
  const t = new Date(fecha).getTime();
  const dia = Number.isFinite(t) ? Math.floor(t / DIA_MS) : 0;
  return TUTORIALES[((dia % TUTORIALES.length) + TUTORIALES.length) % TUTORIALES.length];
}
const PLANTILLA_BASE = {
  titular: '¿Tu negocio vive pegado al WhatsApp?',
  texto: 'Llevo más de quince años en tecnología y hoy ayudo a negocios pequeños a no perder clientes. Mi agente contesta, muestra los horarios libres y agenda la cita por ti.'
};

// Titular según el tipo de gancho que más está ganando en el banco (ADR-016). Es la ESTRUCTURA del gancho dicha con
// las palabras de Lion; nunca la frase de otro. Sin cifras (la regla del guion las rechaza).
const TITULAR_POR_TIPO = {
  pov: 'POV: es de noche y otra vez te piden cita',
  error_comun: 'El error que te hace perder citas',
  secreto: 'Lo que nadie te dice de tu WhatsApp',
  lista: 'Tres cosas que tu WhatsApp debería hacer solo',
  antes_despues: 'Antes contestaba todo; ahora mi agente agenda',
  historia: 'Yo también perdía clientes por contestar tarde',
  como_hacer: 'Cómo agendar citas sin soltar a tu cliente'
};

/**
 * Cambia el titular de la plantilla por uno con el tipo de gancho ganador. Sin gancho (o tipo pregunta) no cambia, y
 * tampoco si una lección dijo evitar ese tipo: la plantilla ya pregunta por el dolor del que mira.
 */
function conGancho(plantilla, gancho) {
  const tit = gancho && lecciones.tipoPermitido(gancho.tipo) && TITULAR_POR_TIPO[gancho.tipo];
  return tit ? { ...plantilla, titular: tit } : plantilla;
}

function palabras(texto) {
  return String(texto || '').trim().split(/\s+/).filter(Boolean).length;
}

/** El guion final siempre cierra con la llamada a la acción y sin cifras. */
function validarGuion(g, { permitidos = pruebaSocial.numerosPermitidos() } = {}) {
  const titular = String(g && g.titular || '').trim();
  const texto = String(g && g.texto || '').trim();
  if (!titular || !texto) throw new Error('el guion vino sin titular o sin texto');
  const inventados = (`${titular} ${texto}`.match(/\d+(?:[.,]\d+)*/g) || []).filter((n) => !permitidos.has(n));
  if (inventados.length) throw new Error(`el guion trae cifras que no son del caso real (${inventados.join(', ')}) y la IA no puede inventarlas`);
  if (palabras(texto) > MAX_PALABRAS) throw new Error(`el texto pasa de ${MAX_PALABRAS} palabras`);
  // Un cierre viejo con GUÍA (de la IA o de una plantilla) se quita: el cierre de ahora es CITAS.
  const sinGuia = texto.replace(/[^.!?]*\bGU[ÍI]A\b[^.!?]*[.!?]?/g, '').replace(/\s+/g, ' ').trim();
  return { titular, texto: /\bCITAS\b/.test(sinGuia) ? sinGuia : `${sinGuia} ${CTA}`.trim() };
}

/** Etiqueta del embudo para el guion: { embudo: 'TOFU' | 'MOFU' | 'BOFU' } o nada si no hay etapa. */
function etiqueta(etapa) {
  return lecciones.EMBUDO[etapa] ? { embudo: lecciones.EMBUDO[etapa].sigla } : {};
}

/**
 * Guion con plantilla. Con la etapa "atraer" del embudo sale el tutorial del día (con su propio titular); con otra
 * etapa, la plantilla del tema del viral o, si no hay, la de la etapa.
 */
async function guionSimulado(viral, gancho = null, etapa = null, { fecha = new Date() } = {}) {
  if (etapa === 'atraer') {
    const tut = tutorialDelDia(fecha);
    return { ...validarGuion(tut), escena: tut.escena, fuente: 'plantilla', tema: lecciones.TEMA_TUTORIAL, gancho: null, etapa, ...etiqueta(etapa) };
  }
  const temaViral = viral && viral.explicacion && viral.explicacion.tema;
  const tema = etapa ? lecciones.temaParaEtapa(etapa, temaViral) : temaViral;
  const p = conGancho(PLANTILLAS[tema] || PLANTILLA_BASE, gancho);
  return { ...validarGuion(p), fuente: 'plantilla', tema: PLANTILLAS[tema] ? tema : null, gancho: gancho && lecciones.tipoPermitido(gancho.tipo) ? gancho.tipo : null, etapa, ...etiqueta(etapa) };
}

/** Instrucción del gancho para la IA: el tipo que gana y ejemplos que NO debe copiar. */
function promptGancho(gancho) {
  if (!gancho || !lecciones.tipoPermitido(gancho.tipo)) return '';
  const ejemplos = (gancho.ejemplos || []).map((e) => e.texto).filter(Boolean).slice(0, 3);
  return `El titular es el gancho de los primeros 3 segundos: usa este tipo de gancho, que está rindiendo más de lo normal en tu nicho y en cuentas grandes: ${gancho.descripcion}. `
    + (ejemplos.length ? `Ejemplos reales solo para que veas la estructura (no copies sus palabras): ${JSON.stringify(ejemplos)}. ` : '');
}

function geminiGuionista({ apiKey = process.env.GEMINI_API_KEY, Gemini, personalidad = cargarPersonalidad(), marca = agenteBranding() } = {}) {
  return async function escribir(viral, gancho = null, etapa = null) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const e = (viral && viral.explicacion) || {};
    const prompt = `${personalidad.texto} ${marca.prompt()} `
      + 'Escribe el guion de un video vertical corto para vender el agente de WhatsApp que contesta y agenda citas '
      + 'a negocios pequeños de Colombia (pilates, uñas, barberías). Lo dices tú, en primera persona y con tu forma de ser. '
      + 'Toma la idea de este video que pegó, sin copiar sus palabras. Responde SOLO JSON con titular (máximo 8 palabras, pregunta o frase '
      + `que enganche) y texto (máximo 40 palabras, español de Colombia). No pongas otras cifras ni prometas resultados. `
      + `${pruebaSocial.datoParaPrompt()} `
      + (etapa === 'atraer' ? '' : promptGancho(gancho))
      + (lecciones.EMBUDO[etapa] ? `${lecciones.EMBUDO[etapa].prompt} ` : '')
      + lecciones.promptLecciones()
      + `Idea: ${JSON.stringify({ gancho: e.gancho, tema: e.tema, formato: e.formato, comoAdaptarlo: e.comoAdaptarlo })}`;
    const result = await model.generateContent(prompt);
    const guion = validarGuion(JSON.parse(result.response.text()));
    // El agente de branding revisa que suene al personaje; si no, se usa la plantilla (que sí cumple).
    const revision = marca.revisar(guion);
    if (!revision.ok) throw new Error(`no sigue la ficha del personaje: ${revision.problemas.join(', ')}`);
    const tema = etapa ? lecciones.temaParaEtapa(etapa, e.tema) : (e.tema || null);
    return { ...guion, fuente: 'gemini', tema, gancho: etapa !== 'atraer' && gancho && lecciones.tipoPermitido(gancho.tipo) ? gancho.tipo : null, etapa, ...etiqueta(etapa) };
  };
}

function defaultGuionista(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiGuionista({ apiKey: env.GEMINI_API_KEY });
  return guionSimulado;
}

/** Escribe el guion; si la IA falla o se sale de las reglas, usa la plantilla y lo dice. */
async function escribirGuion(viral, { guionista = defaultGuionista(), gancho = null, etapa = null } = {}) {
  try {
    return await guionista(viral, gancho, etapa);
  } catch (error) {
    return { ...(await guionSimulado(viral, gancho, etapa)), aviso: `La IA no sirvió para el guion (${error.message}); usé la plantilla.` };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Varias versiones + juez ciego (29 dic 2026, ADR-066).
//
// En fácil: antes el guionista escribía UN guion y ese se animaba. Ahora escribe 3 o 4 versiones distintas (otro
// gancho, o el mismo texto más corto) y el juez ciego escoge la mejor sin saber cuál es cuál. Solo la ganadora pasa a
// animar y a poner voz, así un guion flojo no gasta horas de animación.
// Técnico: generación de candidatos + selección (*best-of-n*). Con IA es UNA sola llamada que pide n versiones en JSON
// (no n llamadas), para no multiplicar el gasto. Truco: "best of n" = "el mejor de n", como el mejor de 3 en fútbol.

// Gancho de escena por tema: máximo 4 palabras, le habla a ella y es una escena que reconoce (kit de videos).
const ESCENA_POR_TEMA = {
  'agenda y citas': '¿Te piden cita ahorita?',
  'contestar WhatsApp': '¿Lo dejaste en visto?',
  'clientes que faltan': '¿Otra vez te plantaron?',
  'trabajar solo': '¿Tú atiendes el WhatsApp?',
  'día a día del negocio': '¿Tu agenda se llena sola?',
  [lecciones.TEMA_TUTORIAL]: 'Tu WhatsApp Business, hoy'
};
const ESCENA_BASE = 'Te escriben de noche';

const VERSIONES_POR_DEFECTO = 4;

function cuantasVersiones(env = process.env) {
  const n = Number(env.GUION_VERSIONES || VERSIONES_POR_DEFECTO);
  return Number.isFinite(n) ? Math.max(1, Math.min(juezCiego.MAX_VERSIONES, Math.round(n))) : VERSIONES_POR_DEFECTO;
}

/** El mismo texto sin la frase de la prueba social: la versión corta cuando la larga pasa del tope de duración. */
function textoCorto(texto) {
  const frase = pruebaSocial.frasePruebaSocial();
  return frase && texto.includes(frase) ? texto.replace(frase, '').replace(/\s+/g, ' ').trim() : null;
}

/**
 * Versiones con plantillas (sin IA): cruza titulares (el de escena, el de la plantilla, el del gancho ganador y dos
 * estructuras de siempre) con el texto corto y el completo. Quita repetidas y deja máximo n. Todas pasan validarGuion.
 */
async function versionesSimuladas(viral, gancho = null, etapa = null, n = VERSIONES_POR_DEFECTO) {
  const base = await guionSimulado(viral, gancho, etapa);
  const sinGancho = await guionSimulado(viral, null, etapa);
  // De relleno, dos estructuras de gancho de siempre (error común y POV), para que haya 3 o 4 versiones distintas.
  const relleno = ['error_comun', 'pov'].filter((t) => lecciones.tipoPermitido(t)).map((t) => TITULAR_POR_TIPO[t]);
  const titulares = [base.escena || ESCENA_POR_TEMA[base.tema] || ESCENA_BASE, base.titular, sinGancho.titular, ...relleno];
  const corto = textoCorto(base.texto);
  const textos = corto ? [corto, base.texto] : [base.texto];
  const vistas = new Set();
  const salida = [];
  // Primero un titular distinto por versión (con el texto corto si lo hay) y después el texto largo.
  for (const texto of textos) {
    for (const titular of titulares) {
      const clave = `${titular}|${texto}`;
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      try {
        salida.push({ ...base, ...validarGuion({ titular, texto }) });
      } catch (_) { /* una combinación que no cumple no entra */ }
    }
  }
  return salida.slice(0, n);
}

/** Con IA: una sola llamada que devuelve n versiones distintas. Las que no cumplen las reglas se descartan. */
function geminiVersiones({ apiKey = process.env.GEMINI_API_KEY, Gemini, personalidad = cargarPersonalidad(), marca = agenteBranding() } = {}) {
  return async function escribirVarias(viral, gancho = null, etapa = null, n = VERSIONES_POR_DEFECTO) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const e = (viral && viral.explicacion) || {};
    const prompt = `${personalidad.texto} ${marca.prompt()} `
      + `Escribe ${n} versiones DISTINTAS del guion de un video vertical corto para vender el agente de WhatsApp que contesta y agenda citas `
      + 'a negocios pequeños de Colombia (pilates, uñas, barberías). Cambia en cada una el gancho y la escena; no son la misma con otras palabras. '
      + 'Cada titular es el primer cuadro: máximo 4 palabras, le habla a la dueña de tú y es una escena que reconoce (un visto, una cancelación, el celular de noche). '
      + 'Cada texto: máximo 40 palabras, español de Colombia, se lee en unos 20 segundos. No pongas otras cifras ni prometas resultados. '
      + `Responde SOLO JSON: {"versiones":[{"titular":"...","texto":"..."}]}. ${pruebaSocial.datoParaPrompt()} `
      + (etapa === 'atraer' ? '' : promptGancho(gancho))
      + (lecciones.EMBUDO[etapa] ? `${lecciones.EMBUDO[etapa].prompt} ` : '')
      + lecciones.promptLecciones()
      + `Idea: ${JSON.stringify({ gancho: e.gancho, tema: e.tema, formato: e.formato, comoAdaptarlo: e.comoAdaptarlo })}`;
    const result = await model.generateContent(prompt);
    const json = JSON.parse(result.response.text());
    const tema = etapa ? lecciones.temaParaEtapa(etapa, e.tema) : (e.tema || null);
    const extra = { fuente: 'gemini', tema, gancho: etapa !== 'atraer' && gancho && lecciones.tipoPermitido(gancho.tipo) ? gancho.tipo : null, etapa, ...etiqueta(etapa) };
    const validas = [];
    for (const v of (json.versiones || []).slice(0, n)) {
      try {
        const g = validarGuion(v);
        if (marca.revisar(g).ok) validas.push({ ...g, ...extra });
      } catch (_) { /* se descarta la versión que inventa cifras o se pasa de largo */ }
    }
    if (!validas.length) throw new Error('ninguna versión de la IA cumplió las reglas');
    return validas;
  };
}

function defaultVersionista(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiVersiones({ apiKey: env.GEMINI_API_KEY });
  return versionesSimuladas;
}

/** El verificador de datos va prendido salvo VERIFICAR_DATOS=0 (ADR-068). */
function verificarActivo(env = process.env) {
  return env.VERIFICAR_DATOS !== '0';
}

/**
 * Escribe n versiones, el verificador de datos les quita las frases con datos sin fuente (ADR-068) y el juez ciego
 * escoge. Devuelve la ganadora como un guion normal, con `juez` adentro (la tabla de puntajes) y `datos` (cada dato con
 * su fuente) para que Lion y el mensaje de Telegram la muestren. Con n = 1 es el guionista de siempre.
 */
async function escribirConJuez(viral, { versionista = defaultVersionista(), juez = juezCiego.defaultJuez(), n = cuantasVersiones(), gancho = null, etapa = null, azar, verificar = verificarActivo(), datos } = {}) {
  if (n <= 1) return escribirGuion(viral, { gancho, etapa });
  let versiones;
  let aviso = null;
  try {
    versiones = await versionista(viral, gancho, etapa, n);
  } catch (error) {
    versiones = await versionesSimuladas(viral, gancho, etapa, n);
    aviso = `La IA no sirvió para las versiones (${error.message}); usé las plantillas.`;
  }
  let avisoDatos = null;
  if (verificar) {
    const opciones = datos ? { datos } : {};
    const r = verificadorDatos.limpiarVersiones(versiones, opciones);
    avisoDatos = r.aviso;
    if (r.versiones.length) {
      versiones = r.versiones;
    } else {
      // Ninguna versión quedó en pie: las plantillas solo usan datos del banco, así que siempre pasan.
      versiones = verificadorDatos.limpiarVersiones(await versionesSimuladas(viral, gancho, etapa, n), opciones).versiones;
      avisoDatos = `${avisoDatos} Ninguna versión quedó con datos comprobados; usé las plantillas.`;
    }
  }
  const veredicto = await juezCiego.juzgarCiego(versiones, { juez, azar });
  const avisos = [aviso, avisoDatos, veredicto.aviso].filter(Boolean);
  return { ...veredicto.ganador, juez: { ...veredicto, ganador: undefined }, ...(avisos.length ? { aviso: avisos.join(' ') } : {}) };
}

module.exports = { escribirGuion, guionSimulado, conGancho, promptGancho, TITULAR_POR_TIPO, geminiGuionista, defaultGuionista, validarGuion, PLANTILLAS, PLANTILLA_TUTORIAL, TUTORIALES, tutorialDelDia, CTA,
  escribirConJuez, versionesSimuladas, geminiVersiones, defaultVersionista, cuantasVersiones, textoCorto, ESCENA_POR_TEMA, ESCENA_BASE, verificarActivo };
