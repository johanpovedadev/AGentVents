const { esHistoria } = require('./lecciones');

/**
 * Juez ciego de guiones (29 dic 2026, ADR-066). Idea tomada de la "Oficina Virtual de Super Agentes" de Melisa Escobar:
 * el guionista escribe 3 o 4 versiones y un juez escoge la mejor ANTES de animar, para que no salgan videos flojos.
 *
 * En fácil: es como un concurso de canto con jurado de espaldas. El jurado no sabe quién canta (ni si la versión la
 * escribió la IA, una plantilla o Johan): solo oye la canción. Las versiones se barajan, se les quita el nombre y se
 * llaman A, B, C y D. El juez las califica con la lista de lo que ya sabemos que funciona (docs/marca/kit-de-videos.md)
 * y solo la ganadora pasa a animar y a poner voz.
 *
 * Técnico: evaluación a ciegas (*blind evaluation*) con un "LLM como juez" (*LLM-as-a-judge*) opcional. Las versiones se
 * anonimizan (sin `fuente`, autor ni orden original) y se barajan con Fisher–Yates antes de llegar al juez, para quitar
 * el sesgo de posición (*position bias*: el juez tiende a premiar la primera) y el de autor. El juez por defecto son
 * reglas fijas (no gasta IA ni tokens). Con JUEZ_IA=1, ALLOW_REAL_AI=1 y GEMINI_API_KEY, Gemini ordena las versiones que
 * pasaron las reglas y puede proponer una corrección de la ganadora; las reglas siguen mandando: la IA no puede escoger
 * una versión descalificada ni meter una corrección que las rompa.
 * Truco para recordarlo: "ciego" = el juez no ve la etiqueta, solo el contenido, como la cata a ciegas del vino.
 *
 * Qué tan seguro es esto: los criterios salen de las vistas de los reels de prueba de una sola cuenta (29 dic). Son la
 * mejor pista que hay, no una ley; si un reel que el juez castigó rinde mejor, se cambia el criterio con sus números.
 */

// La voz de Lion va a unas 4 sílabas por segundo (kit, regla 6).
const SILABAS_POR_SEGUNDO = 4;
// Meta de duración: 18 a 22 s; más de 25 s no se vuelve a hacer (kit, 29 dic 2026).
const DURACION = { minS: 18, maxS: 22, topeS: 25 };
// Una escena nueva cada 2,5 a 3 s; ninguna pasa de 3,5 s salvo la del mensaje para leer (kit).
const TOMA = { idealS: 3, topeS: 3.5 };
// Puntaje mínimo para que la ganadora pase a animar.
const PUNTAJE_MINIMO = 60;
const MAX_VERSIONES = 4;
const LETRAS = 'ABCD';

// \b de JavaScript no entiende tildes ("tú", "llegó"), así que las palabras se cortan con letras Unicode.
const palabra = (alternativas, inicio = '') => new RegExp(`${inicio}(?<![\\p{L}\\d])(${alternativas})(?![\\p{L}\\d])`, 'iu');

// Le habla de tú: pronombres, o verbos en tú (pierdes, contestas, dejaste, perdiste...).
const HABLA_DE_ELLA = palabra('t[uú]|te|ti|tus|contigo|usted|\\p{L}+aste|\\p{L}+iste|pierdes|contestas|atiendes|cobras|tienes|quieres|sabes|haces|esperas|respondes|agendas|vives|trabajas|cierras|abres');
const PRIMERA_PERSONA = palabra('yo|mi|me|m[ií]s|nosotros|viv[ií]a|era|estaba|trabajaba|tuve|perd[ií]', '^[\\s¿¡]*');
// Escenas que la dueña reconoce (kit, regla 4 de lo que no se vuelve a hacer).
const ESCENA_CONCRETA = new RegExp(`\\d{1,2}:\\d{2}|${palabra('noche|madrugada|medianoche|visto|cancel\\p{L}*|plant\\p{L}*|lleg[óo]|tarde|cita\\p{L}*|celular|whatsapp|mensaje\\p{L}*|client[ae]s?|agenda\\p{L}*|cupo\\p{L}*|chat\\p{L}*|horario\\p{L}*|espera\\p{L}*|confirm\\p{L}*').source}`, 'iu');
const FRASE_ABSTRACTA = /(cambia cuando entiendes|entiendes esto|lo que nadie te dice|el secreto|esto cambia|cambiar[aá] tu vida|mentalidad)/i;
const FECHA_ESPECIAL = palabra('navidad|nochebuena|a[ñn]o nuevo|fin de a[ñn]o|d[ií]a de la madre|san valent[ií]n|amor y amistad|halloween|d?el (?:24|31)');
const PROBLEMA_DE_CITAS = palabra('cita\\p{L}*|cancel\\p{L}*|plant\\p{L}*|agenda\\p{L}*|cupo\\p{L}*|lleg[óo] tarde|no lleg\\p{L}*|reserva\\p{L}*');
// Sin precio, sin oferta y sin porcentajes (kit, regla 5).
// ("No perdiste por precio" no es un precio: solo cuenta una cifra con moneda, un porcentaje o una oferta.)
const PRECIO_U_OFERTA = new RegExp(`\\$\\s?\\d|\\d\\s?%|\\d[\\d.,]*\\s?(mil\\s)?(pesos|USD|d[oó]lares)|${palabra('por ciento|descuento|oferta|gratis|precio especial').source}`, 'iu');

function palabras(t) {
  return String(t || '').trim().split(/\s+/).filter(Boolean);
}

/** Sílabas aproximadas en español: grupos de vocales por palabra (un número cuenta por sus dígitos). */
function silabas(texto) {
  return palabras(texto).reduce((acc, p) => {
    const digitos = (p.match(/\d/g) || []).length;
    const grupos = (p.toLowerCase().match(/[aeiouáéíóúü]+/g) || []).length;
    return acc + Math.max(1, grupos + digitos * 2);
  }, 0);
}

/** Duración estimada leída por Lion. Si la versión ya trae su duración medida (`duracionS`), se usa esa. */
function duracionEstimada(v) {
  const medida = Number(v && v.duracionS);
  if (Number.isFinite(medida) && medida > 0) return medida;
  return Math.round((silabas(`${v.titular || ''} ${v.texto || ''}`) / SILABAS_POR_SEGUNDO) * 10) / 10;
}

/**
 * Los criterios, cada uno con sus puntos. Devuelven { puntos, nota } y algunos `veto` (descalifica). Están en el orden
 * en que se los lee el juez de IA. `aplica(v)` dice si el criterio se puede medir con lo que trae la versión.
 */
const CRITERIOS = [
  {
    id: 'duracion', puntos: 25,
    regla: `Dura entre ${DURACION.minS} y ${DURACION.maxS} s leída por Lion (4 sílabas por segundo); más de ${DURACION.topeS} s no se hace.`,
    medir(v) {
      const s = duracionEstimada(v);
      if (s > DURACION.topeS) return { puntos: 0, veto: `dura unos ${s} s y el tope es ${DURACION.topeS} s` };
      if (s >= DURACION.minS && s <= DURACION.maxS) return { puntos: 25 };
      if (s < 12) return { puntos: 10, nota: `muy corto (unos ${s} s)` };
      return { puntos: 18, nota: `unos ${s} s, la meta es ${DURACION.minS} a ${DURACION.maxS} s` };
    }
  },
  {
    id: 'gancho-de-ella', puntos: 20,
    regla: 'El gancho habla de ella, la dueña ("¿Cuántos dejaste en visto?"), nunca de Lion en primera persona.',
    medir(v) {
      const t = String(v.titular || '');
      if (PRIMERA_PERSONA.test(t) || esHistoria(t)) return { puntos: 0, veto: 'el gancho habla en primera persona' };
      // Una escena de su clienta en tercera persona ("Llegó 30 minutos tarde") también sirve; de tú es lo mejor.
      return HABLA_DE_ELLA.test(t) ? { puntos: 20 } : { puntos: 15, nota: 'el gancho no le habla a ella de tú' };
    }
  },
  {
    id: 'escena-concreta', puntos: 20,
    regla: 'El gancho es una escena concreta que ella reconoce (un retraso, un visto, una cancelación, el celular de noche), no una frase abstracta.',
    medir(v) {
      const t = String(v.titular || '');
      if (FRASE_ABSTRACTA.test(t)) return { puntos: 0, veto: 'el gancho es una frase abstracta' };
      if (ESCENA_CONCRETA.test(t)) return { puntos: 20 };
      return ESCENA_CONCRETA.test(String(v.texto || '')) ? { puntos: 10, nota: 'la escena concreta llega tarde, no está en el gancho' } : { puntos: 0, nota: 'no hay una escena concreta' };
    }
  },
  {
    id: 'gancho-corto', puntos: 15,
    regla: 'El primer cuadro dice máximo 4 palabras.',
    medir(v) {
      const n = palabras(v.titular).length;
      if (n <= 4) return { puntos: 15 };
      if (n <= 6) return { puntos: 8, nota: `el gancho tiene ${n} palabras (meta: 4)` };
      return { puntos: 0, nota: `el gancho tiene ${n} palabras, es un gancho largo` };
    }
  },
  {
    id: 'cierre', puntos: 10,
    regla: 'Cierra con "Síguenos para aprender más y comenta CITAS".',
    medir(v) {
      const t = String(v.texto || '');
      if (/\bCITAS\b/.test(t) && /s[ií]guenos/i.test(t)) return { puntos: 10 };
      return /\bCITAS\b/.test(t) ? { puntos: 5, nota: 'falta el "síguenos para aprender más"' } : { puntos: 0, nota: 'no cierra con CITAS' };
    }
  },
  {
    id: 'sin-precio', puntos: 10,
    regla: 'Sin precio, sin oferta y sin porcentajes. Fechas especiales solo con un problema de citas.',
    medir(v) {
      const todo = `${v.titular || ''} ${v.texto || ''}`;
      if (PRECIO_U_OFERTA.test(todo)) return { puntos: 0, veto: 'trae precio, oferta o porcentaje' };
      if (FECHA_ESPECIAL.test(todo) && !PROBLEMA_DE_CITAS.test(v.titular || '')) return { puntos: 0, veto: 'fecha especial sin un problema de citas en el gancho' };
      return { puntos: 10 };
    }
  },
  {
    id: 'ritmo', puntos: 20,
    regla: `Se mueve desde el primer cuadro y cambia de escena cada ${TOMA.idealS} s; ninguna escena pasa de ${TOMA.topeS} s salvo la del mensaje para leer.`,
    aplica: (v) => Array.isArray(v.tomas) && v.tomas.length > 0,
    medir(v) {
      if (v.tomas[0].mueve === false) return { puntos: 0, veto: 'el primer cuadro está quieto (título fijo o pantalla negra)' };
      const largas = v.tomas.filter((t) => !t.leer && Number(t.s) > TOMA.topeS);
      if (largas.length) return { puntos: 0, veto: `${largas.length === 1 ? 'una escena dura' : `${largas.length} escenas duran`} más de ${TOMA.topeS} s` };
      const quietas = v.tomas.filter((t) => t.mueve === false).length;
      return quietas ? { puntos: 10, nota: `${quietas} ${quietas === 1 ? 'escena quieta' : 'escenas quietas'}` } : { puntos: 20 };
    }
  }
];

/** Califica UNA versión anónima con las reglas: { puntaje 0-100, descalificada, motivos (vetos), notas }. */
function calificar(v) {
  let gana = 0;
  let total = 0;
  const motivos = [];
  const notas = [];
  for (const c of CRITERIOS) {
    if (c.aplica && !c.aplica(v)) continue;
    const r = c.medir(v);
    total += c.puntos;
    gana += r.puntos;
    if (r.veto) motivos.push(r.veto);
    if (r.nota) notas.push(r.nota);
  }
  return { puntaje: Math.round((gana / total) * 100), descalificada: motivos.length > 0, motivos, notas };
}

/** Juez por defecto: reglas fijas, sin IA. Recibe solo las versiones anónimas. */
async function juezReglas(anonimas) {
  return { juez: 'reglas', notas: anonimas.map((v) => ({ letra: v.letra, ...calificar(v) })) };
}

/** Lo único que ve el juez: la letra y el contenido. Nada de quién la escribió ni en qué orden llegó. */
function anonimizar(v, letra) {
  const a = { letra, titular: String(v.titular || '').trim(), texto: String(v.texto || '').trim() };
  if (Array.isArray(v.tomas)) a.tomas = v.tomas.map((t) => ({ s: t.s, mueve: t.mueve, leer: Boolean(t.leer) }));
  if (Number.isFinite(Number(v.duracionS)) && Number(v.duracionS) > 0) a.duracionS = Number(v.duracionS);
  return a;
}

/** Baraja (Fisher–Yates). `azar` se inyecta en las pruebas para que el orden sea fijo. */
function barajar(n, azar = Math.random) {
  const orden = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  return orden;
}

/**
 * Juez de IA (Gemini). Solo ordena las versiones que pasaron las reglas y puede proponer una corrección de la ganadora.
 * Nunca se usa en pruebas con tokens reales: las pruebas le pasan una clase falsa.
 */
function juezGemini({ apiKey = process.env.GEMINI_API_KEY, Gemini, modelo } = {}) {
  return async function juzgar(anonimas) {
    const reglas = await juezReglas(anonimas);
    const vivas = anonimas.filter((v) => !reglas.notas.find((n) => n.letra === v.letra).descalificada);
    if (vivas.length < 2) return reglas;
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const { geminiModel } = require('../aiModel');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: modelo || geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    const prompt = 'Eres un juez ciego de guiones de videos verticales cortos para dueñas de negocios con citas en Colombia. '
      + 'No sabes quién escribió cada versión: júzgalas solo por su contenido. Califica de 0 a 100 cuál va a retener más '
      + 'en los primeros 3 segundos y a hacer que comenten CITAS, con estas reglas: '
      + CRITERIOS.map((c) => `- ${c.regla}`).join(' ')
      + ' Responde SOLO JSON: {"ranking":[{"letra":"A","puntaje":0,"porque":"..."}],"correccion":{"letra":"A","titular":"...","texto":"..."}}. '
      + 'La corrección es opcional, solo de la ganadora, y no agrega cifras, precios ni promesas. '
      + `Versiones: ${JSON.stringify(vivas)}`;
    const r = await model.generateContent(prompt);
    const json = JSON.parse(r.response.text());
    const ranking = (json.ranking || []).filter((x) => vivas.some((v) => v.letra === x.letra));
    if (!ranking.length) throw new Error('la IA no ordenó ninguna versión válida');
    const notas = reglas.notas.map((n) => {
      const ia = ranking.find((x) => x.letra === n.letra);
      // Puntaje final: mitad reglas y mitad IA. Las descalificadas quedan descalificadas.
      return ia ? { ...n, puntaje: Math.round((n.puntaje + Number(ia.puntaje || 0)) / 2), porque: ia.porque || null } : n;
    });
    return { juez: 'gemini', notas, correccion: json.correccion || null };
  };
}

function juezIaActivo(env = process.env) {
  return env.JUEZ_IA === '1' && env.ALLOW_REAL_AI === '1' && Boolean(env.GEMINI_API_KEY);
}

function defaultJuez(env = process.env) {
  return juezIaActivo(env) ? juezGemini({ apiKey: env.GEMINI_API_KEY }) : juezReglas;
}

/**
 * Juzga a ciegas de 2 a 4 versiones y devuelve la ganadora.
 * Resultado: { ganador (la versión original, con su metadata), indice, letra, puntaje, aprobado, corregido, juez,
 *   tabla: [{ letra, version (1..n en el orden original), puntaje, descalificada, motivos, notas }], aviso }.
 * `aprobado` es false si ninguna pasó las reglas o la mejor no llega a PUNTAJE_MINIMO: entonces Lion la devuelve.
 * `verificar` (opcional, ADR-068): función que revisa los datos de una versión ({ sinFuente }); la que trae un dato sin
 * fuente queda fuera. El escogedor de reels no lo pasa, así que su puntaje no cambia.
 */
async function juzgarCiego(versiones, { juez = defaultJuez(), azar = Math.random, minimo = PUNTAJE_MINIMO, verificar = null } = {}) {
  const lista = (versiones || []).filter((v) => v && v.titular && v.texto).slice(0, MAX_VERSIONES);
  if (!lista.length) throw new Error('el juez no recibió ninguna versión con titular y texto');
  const orden = barajar(lista.length, azar);
  const anonimas = orden.map((idx, pos) => anonimizar(lista[idx], LETRAS[pos]));
  let veredicto;
  let aviso = null;
  try {
    veredicto = await juez(anonimas);
  } catch (error) {
    veredicto = await juezReglas(anonimas);
    aviso = `El juez de IA no sirvió (${error.message}); juzgué con las reglas.`;
  }
  const tabla = anonimas.map((a, pos) => {
    const n = veredicto.notas.find((x) => x.letra === a.letra) || { ...calificar(a), letra: a.letra };
    const fila = { letra: a.letra, version: orden[pos] + 1, puntaje: n.puntaje, descalificada: n.descalificada, motivos: [...(n.motivos || [])], notas: n.notas, porque: n.porque || null };
    // Verificador de datos (ADR-068): un dato sin fuente descalifica, igual que lo que el kit dice que no se hace.
    if (verificar) {
      const sinFuente = verificar(a).sinFuente;
      if (sinFuente.length) {
        fila.descalificada = true;
        fila.motivos.push(`dato sin fuente: "${sinFuente.map((x) => x.frase).join('", "')}"`);
      }
    }
    return fila;
  }).sort((x, y) => (x.descalificada - y.descalificada) || (y.puntaje - x.puntaje));
  const mejor = tabla[0];
  let ganador = lista[mejor.version - 1];
  let corregido = false;
  // La corrección de la IA solo entra si es de la ganadora y las reglas le dan igual o más puntaje.
  const c = veredicto.correccion;
  if (c && c.letra === mejor.letra && c.titular && c.texto) {
    const r = calificar(anonimizar({ ...ganador, titular: c.titular, texto: c.texto }, mejor.letra));
    if (!r.descalificada && r.puntaje >= calificar(anonimizar(ganador, mejor.letra)).puntaje) {
      ganador = { ...ganador, titular: String(c.titular).trim(), texto: String(c.texto).trim() };
      corregido = true;
    }
  }
  const aprobado = !mejor.descalificada && mejor.puntaje >= minimo;
  return { ganador, indice: mejor.version - 1, letra: mejor.letra, puntaje: mejor.puntaje, aprobado, corregido, juez: veredicto.juez, total: lista.length, tabla, aviso };
}

/** Una línea para Telegram: "⚖️ Juez ciego: ganó la versión 3 de 4 (B, 88/100)". */
function lineaJuez(r) {
  if (!r) return '';
  const base = `⚖️ Juez ciego (${r.juez === 'gemini' ? 'reglas + IA' : 'reglas, sin IA'}): ${r.aprobado ? 'ganó' : 'ninguna pasó; la mejor fue'} la versión ${r.indice + 1} de ${r.total} (${r.puntaje}/100)${r.corregido ? ', con una corrección' : ''}.`;
  const fuera = r.tabla.filter((t) => t.descalificada).map((t) => `versión ${t.version}: ${t.motivos.join(', ')}`);
  return fuera.length ? `${base} Fuera: ${fuera.join('; ')}.` : base;
}

module.exports = {
  juzgarCiego, juezReglas, juezGemini, defaultJuez, juezIaActivo, calificar, anonimizar, barajar, silabas, duracionEstimada,
  lineaJuez, CRITERIOS, DURACION, TOMA, PUNTAJE_MINIMO, MAX_VERSIONES
};
