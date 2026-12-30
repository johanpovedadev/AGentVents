const nodeFs = require('node:fs');
const path = require('node:path');
const pruebaSocial = require('./pruebaSocial');

/**
 * Verificador de datos de los guiones (30 dic 2026, ADR-068). Idea tomada de Viralis: "comprueba cada dato en su fuente
 * antes de escribir".
 *
 * En fácil: es el profesor que revisa la tarea con el libro abierto. Lee el guion frase por frase. Si una frase trae una
 * cifra ("96 mensajes"), un porcentaje o una frase de dato ("según un estudio", "la mayoría de clientes", "WhatsApp
 * Business tiene mensaje de ausencia"), busca ese dato en el banco de datos comprobados
 * (`contenido/datos-comprobados.json` y los números reales del estudio de pilates). Si está, la frase queda con su fuente.
 * Si no está, la frase se marca "sin fuente" y sale del guion antes de que el juez ciego escoja. Las frases que solo
 * cuentan una escena ("te escribió a las 11 de la noche") o una opinión no son datos y no se revisan.
 *
 * Técnico: *fact-checking* por reglas contra una base de conocimiento cerrada (*closed-world*, lista blanca): lo que no
 * está en el banco se trata como falso hasta que alguien lea la fuente y lo agregue. Primero se detectan las afirmaciones
 * (*claim detection*) con expresiones regulares y después se emparejan con el banco (*claim matching*): todas las cifras
 * de la frase tienen que ser del mismo dato y la frase tiene que traer una de sus palabras clave. No usa IA ni internet,
 * así que no gasta tokens y en las pruebas da siempre lo mismo.
 * Truco para recordarlo: "claim" es lo que alguien "clama" que es verdad; el verificador pide el recibo.
 *
 * Qué tan seguro es esto: detecta cifras y frases de dato típicas, no todo lo que una persona llamaría un dato. Si una
 * frase se le escapa, se agrega su marcador aquí con una prueba.
 */

const ARCHIVO_BANCO = path.join(__dirname, '..', '..', 'contenido', 'datos-comprobados.json');

/** minúsculas y sin tildes, para comparar sin pelear con "rápidas" y "rapidas". */
function normalizar(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Números que cuentan una escena, no un dato: horas, minutos de retraso y fechas.
const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre';
const NUMERO_DE_ESCENA = new RegExp([
  '\\b\\d{1,2}:\\d{2}\\b',
  '\\ba las \\d{1,2}(?::\\d{2})?\\b',
  '\\b\\d{1,2} (?:de la )?(?:noche|manana|tarde|madrugada)\\b',
  '\\b\\d{1,2} ?(?:a\\. ?m|p\\. ?m|am|pm)\\b',
  '\\b\\d{1,3} (?:minutos|min|horas) (?:tarde|antes|despues|de retraso)\\b',
  `\\b(?:el )?\\d{1,2} de (?:${MESES})\\b`,
  '\\bel (?:24|31)\\b'
].join('|'), 'g');

// Frases de dato aunque no traigan cifras (todo ya normalizado: sin tildes y en minúscula).
const MARCADORES = [
  /\bsegun\b/, /\bestudios?\b(?! de (?:pilates|yoga|unas|belleza|tatuajes|fotografia|grabacion|danza|baile|barberia))/, /\bestadisticas?\b/, /\binvestigaci(?:on|ones)\b/, /\bencuestas?\b/,
  /\bcomprobado\b/, /\bcientific\w*/, /\bla ciencia\b/, /\bla mayoria\b/, /\bcasi todos\b/, /\ben promedio\b/,
  /\bpor ciento\b/, /\bla mitad\b/, /\bel (?:doble|triple)\b/, /\b(?:una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+) de cada (?:\d+|dos|tres|cuatro|cinco|diez|cien|mil)\b/, /\bmill(?:on|ones)\b/,
  /\bel algoritmo\b/, /\b(?:instagram|tiktok|meta|facebook) (?:premia|castiga|prefiere|confirm\w*|dice)\b/,
  // Funciones de WhatsApp Business: decir qué trae la app también es un dato.
  /\b(?:en|a) herramientas\b/, /\bmensajes? de (?:bienvenida|ausencia)\b/, /\brespuestas? rapidas?\b/, /\bmensajes automaticos\b/,
  /\bcatalogo\b/, /\betiquetas\b/
];

// Conteos de una lista o de un paso ("estas 3 cosas", "el día 1", "Dos: mensaje de ausencia"): ordenan, no afirman.
const LISTA = 'cosas|pasos|trucos|ideas|tips|claves|preguntas|errores|formas|maneras|mensajes para copiar|versiones|reglas';
const CONTEO = new RegExp([
  '\\b(?:estas|estos|los|las|tus|mis) \\d\\b',
  `\\b\\d{1,2} (?:${LISTA})\\b`,
  '\\b(?:dia|numero|paso|version|episodio|parte) \\d{1,2}\\b',
  '^\\s*\\d{1,2}\\s*[:.)]'
].join('|'), 'g');

// Números escritos en palabras, como los escribe la voz de Lion ("noventa y seis mensajes"). "un", "una" y "uno" no se
// cuentan: casi siempre son artículo ("una semana"), no cifra.
const UNIDADES = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };
const SUELTOS = {
  ...UNIDADES, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29
};
const DECENAS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CENTENAS = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400,
  cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700,
  setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900
};

/** Cambia los números en palabras por cifras: "noventa y seis" → "96", "dos mil" → "2000". */
function palabrasACifras(norm) {
  const t = norm.split(/(\s+)/);
  const salida = [];
  let i = 0;
  const palabra = (k) => (t[k] || '').replace(/[^a-z]/g, '');
  while (i < t.length) {
    let valor = null;
    let j = i;
    const avanza = () => { j += 2; };
    const w = palabra(j);
    if (CENTENAS[w] !== undefined) { valor = CENTENAS[w]; avanza(); }
    const w2 = palabra(j);
    if (DECENAS[w2] !== undefined) {
      valor = (valor || 0) + DECENAS[w2]; avanza();
      if (palabra(j) === 'y' && (UNIDADES[palabra(j + 2)] !== undefined || palabra(j + 2) === 'uno' || palabra(j + 2) === 'un')) {
        valor += UNIDADES[palabra(j + 2)] || 1; j += 4;
      }
    } else if (SUELTOS[w2] !== undefined) { valor = (valor || 0) + SUELTOS[w2]; avanza(); }
    if (palabra(j) === 'mil' && (valor !== null || j === i)) { valor = (valor || 1) * 1000; avanza(); }
    if (valor === null) { salida.push(t[i]); i += 1; continue; }
    // Lo que venía pegado a la última palabra (coma, punto) se conserva.
    const ultima = t[j - 2] || '';
    salida.push(String(valor) + ultima.replace(/^[a-z]+/, ''));
    if (j - 1 < t.length && j - 1 > i) salida.push(t[j - 1] || '');
    i = j;
  }
  return salida.join('');
}

/** Cifras de la frase que son datos (sin las de escena ni los conteos). "1.200" y "1,200" quedan como "1200". */
function cifras(fraseNorm) {
  const sinEscena = palabrasACifras(fraseNorm).replace(NUMERO_DE_ESCENA, ' ').replace(CONTEO, ' ');
  return (sinEscena.match(/\d+(?:[.,]\d+)*/g) || []).map((n) => n.replace(/[.,](?=\d{3}\b)/g, ''));
}

// Una cifra sola cuenta como dato desde 20. Por debajo casi siempre es parte de la escena ("dos minutos de audio",
// "tres mensajes", "diez minutos libres"); si es un dato de verdad, trae %, "el doble" o "según" y igual se revisa.
const CIFRA_DE_DATO = 20;

/** ¿La frase afirma un dato? Si trae una cifra de 20 o más que no es de escena, un %, o un marcador. */
function esDato(frase) {
  const n = normalizar(frase);
  return cifras(n).some((x) => Number(x) >= CIFRA_DE_DATO) || n.includes('%') || MARCADORES.some((m) => m.test(n));
}

/** Corta el texto en frases (termina en . ! o ? seguido de espacio o del final). */
function frases(texto) {
  return String(texto || '').split(/(?<=[.!?])\s+/).map((f) => f.trim()).filter(Boolean);
}

/** Los datos del estudio de pilates, como entradas del banco: una por periodo (no se mezclan los números). */
function datosDePruebaSocial(casos = pruebaSocial.CASOS) {
  const salida = [];
  for (const c of casos) {
    for (const [periodo, d] of [['semana', c.ultimos7Dias], ['dia', c.ayer]]) {
      salida.push({
        id: `${c.id}-${periodo}`,
        dice: `${d.mensajes} mensajes en ${d.chats} chats ${periodo === 'semana' ? 'en una semana' : 'en un día'}, ${c.comoSeNombra}`,
        numeros: [String(d.mensajes), String(d.chats)],
        claves: ['mensajes', 'chats'],
        fuente: c.fuente,
        enlace: null,
        comprobado: null
      });
    }
  }
  return salida;
}

/**
 * Carga el banco: el archivo de datos comprobados más los números del estudio de pilates. Un dato sin fuente o sin
 * claves no entra (un dato sin recibo no es un dato comprobado).
 */
function cargarBanco({ fs = nodeFs, archivo = ARCHIVO_BANCO, casos } = {}) {
  let propios = [];
  if (fs.existsSync(archivo)) {
    const json = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    propios = Array.isArray(json) ? json : (json.datos || []);
  }
  const validos = propios.filter((d) => d && d.id && d.fuente && Array.isArray(d.claves) && d.claves.length);
  return [...datosDePruebaSocial(casos), ...validos].map((d) => ({
    ...d,
    numeros: (d.numeros || []).map(String),
    clavesNorm: d.claves.map(normalizar),
    contextoNorm: (d.contexto || []).map(normalizar)
  }));
}

/**
 * El dato del banco que respalda la frase, o null. Todas sus cifras tienen que ser de ese dato y la frase tiene que traer
 * una de sus claves. Si el dato tiene `contexto`, el guion completo tiene que hablar de eso (así "el doble" de un estudio
 * de interrupciones no respalda "vendes el doble").
 */
function buscarDato(frase, banco, guionNorm = '') {
  const n = normalizar(frase);
  const nums = cifras(n);
  const todo = `${guionNorm} ${n}`;
  return banco.find((d) => nums.every((x) => d.numeros.includes(x))
    && d.clavesNorm.some((k) => n.includes(k))
    && (!d.contextoNorm.length || d.contextoNorm.some((k) => todo.includes(k)))) || null;
}

let bancoPorDefecto = null;
function banco() {
  if (!bancoPorDefecto) bancoPorDefecto = cargarBanco();
  return bancoPorDefecto;
}

/**
 * Revisa un guion { titular, texto }. Devuelve:
 *   revisadas: [{ frase, donde: 'titular'|'texto', estado: 'comprobado'|'sin-fuente', fuente, enlace, id }]
 *   comprobados, sinFuente (las listas por estado), titularSinFuente, ok (true si no hay nada sin fuente) y
 *   limpio: { titular, texto } con las frases sin fuente quitadas del texto (el titular no se toca: si no tiene fuente,
 *   la versión entera no sirve).
 */
function verificar(guion, { datos = banco() } = {}) {
  const titular = String(guion && guion.titular || '').trim();
  const partes = [
    ...(titular ? [{ frase: titular, donde: 'titular' }] : []),
    ...frases(guion && guion.texto).map((frase) => ({ frase, donde: 'texto' }))
  ];
  const revisadas = [];
  const quedan = [];
  const guionNorm = normalizar(`${titular} ${guion && guion.texto || ''}`);
  for (const p of partes) {
    if (!esDato(p.frase)) {
      if (p.donde === 'texto') quedan.push(p.frase);
      continue;
    }
    const d = buscarDato(p.frase, datos, guionNorm);
    revisadas.push(d
      ? { ...p, estado: 'comprobado', id: d.id, fuente: d.fuente, enlace: d.enlace || null }
      : { ...p, estado: 'sin-fuente', id: null, fuente: null, enlace: null });
    if (d && p.donde === 'texto') quedan.push(p.frase);
  }
  const sinFuente = revisadas.filter((r) => r.estado === 'sin-fuente');
  return {
    revisadas,
    comprobados: revisadas.filter((r) => r.estado === 'comprobado'),
    sinFuente,
    titularSinFuente: sinFuente.some((r) => r.donde === 'titular'),
    ok: sinFuente.length === 0,
    limpio: { titular, texto: quedan.join(' ') }
  };
}

/**
 * Para el video del día: revisa cada versión antes del juez. Quita las frases sin fuente y descarta la versión si el
 * gancho mismo es un dato sin fuente. Devuelve { versiones (las que sirven, con `datos` = sus fuentes), quitadas, aviso }.
 */
function limpiarVersiones(versiones, { datos = banco() } = {}) {
  const salida = [];
  let frasesQuitadas = 0;
  let descartadas = 0;
  for (const v of versiones || []) {
    const r = verificar(v, { datos });
    frasesQuitadas += r.sinFuente.filter((x) => x.donde === 'texto').length;
    if (r.titularSinFuente || !r.limpio.texto) {
      descartadas += 1;
      continue;
    }
    salida.push({ ...v, texto: r.limpio.texto, datos: r.comprobados.map(({ frase, fuente, enlace }) => ({ frase, fuente, enlace })) });
  }
  const partes = [];
  if (frasesQuitadas) partes.push(`quité ${frasesQuitadas} ${frasesQuitadas === 1 ? 'frase' : 'frases'} con datos sin fuente`);
  if (descartadas) partes.push(`descarté ${descartadas} ${descartadas === 1 ? 'versión' : 'versiones'} con el gancho sin fuente`);
  return { versiones: salida, frasesQuitadas, descartadas, aviso: partes.length ? `Verificador: ${partes.join(' y ')}.` : null };
}

/** Una línea por frase revisada, para la consola o Telegram. */
function informe(r) {
  if (!r.revisadas.length) return 'Sin datos que comprobar (solo escenas y opiniones).';
  return r.revisadas.map((x) => (x.estado === 'comprobado'
    ? `✅ "${x.frase}" (fuente: ${x.fuente}${x.enlace ? `, ${x.enlace}` : ''})`
    : `❌ "${x.frase}" no tiene fuente en el banco${x.donde === 'titular' ? ' (es el gancho)' : ''}`)).join('\n');
}

module.exports = {
  verificar, limpiarVersiones, informe, cargarBanco, buscarDato, esDato, cifras, frases, normalizar, palabrasACifras, datosDePruebaSocial,
  ARCHIVO_BANCO
};
