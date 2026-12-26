const path = require('node:path');

/**
 * Subtítulos del video del día en formato ASS (el que entiende libass dentro de FFmpeg), al estilo de los reels que
 * más enganchan (estudio de viralis.ai, 26 dic 2026, ADR-053).
 *
 * En fácil: en vez de un bloque de texto con borde grueso, sale UNA sola línea corta (hasta 4 palabras) y las palabras
 * van apareciendo a medida que Lion las dice. La palabra que se está diciendo va en blanco y da un saltico; las que ya
 * se dijeron quedan en gris suave; los números y las palabras en mayúscula (como GUÍA) van en el naranja de Lion. El
 * titular solo se ve los primeros 3 segundos, como gancho, para que después quede un solo texto en pantalla. Y cuando
 * el guion dice un dato real del estudio de pilates, aparece una tarjeta con el número y debajo de dónde sale.
 *
 * Técnico: generamos el archivo .ass a mano (sin librerías): un estilo por elemento y un evento "Dialogue" por cada
 * palabra de cada frase. Las palabras que faltan por decir van con alfa FF (invisibles) para que la línea no salte de
 * lugar. La tarjeta es un dibujo vectorial de ASS (\p1) con esquinas redondeadas. Todo es puro y se prueba sin FFmpeg.
 * Para memorizarlo: "ASS = estilos arriba, una línea de diálogo por palabra abajo".
 */

const W = 1080;
const H = 1920;
const FUENTE = 'Poppins ExtraBold';
const FUENTE_SUAVE = 'Poppins SemiBold';
const FUENTES_DIR = path.join(__dirname, '..', '..', 'assets', 'fuentes');
const TITULAR_SEGUNDOS = 3;
const MAX_PALABRAS = 4;
const PRUEBA_SEGUNDOS = 3.5;

// Colores en el orden de ASS: &HAABBGGRR (alfa, azul, verde, rojo).
const BLANCO = '&H00FFFFFF&';
const GRIS = '&H00D2C8C8&';
const NARANJA = '&H001F8BFF&'; // #FF8B1F, el naranja de Lion
const OSCURO = '&H00301018&';

const CARD = { x: 110, y: 650, w: 860, h: 340, r: 44 };

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Tiempo de ASS: h:mm:ss.cc (centésimas). */
function assTime(seconds) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const h = Math.floor(cs / 360000);
  const m = String(Math.floor((cs % 360000) / 6000)).padStart(2, '0');
  const s = String(Math.floor((cs % 6000) / 100)).padStart(2, '0');
  return `${h}:${m}:${s}.${String(cs % 100).padStart(2, '0')}`;
}

/** Quita lo que ASS lee como órdenes (llaves y barras invertidas) para que el texto salga tal cual. */
function limpiar(texto) {
  return String(texto || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
}

/** Palabra clave: trae un número o va toda en mayúsculas (GUÍA). Esas salen en naranja. */
function esClave(palabra) {
  const letras = palabra.replace(/[^\p{L}\d]/gu, '');
  if (/\d/.test(letras)) return true;
  return letras.length >= 3 && letras === letras.toUpperCase() && letras !== letras.toLowerCase();
}

/** Reparte el tiempo de una frase entre sus palabras según el largo de cada una. */
function tiemposPalabras(cue) {
  const palabras = limpiar(cue.text).split(' ').filter(Boolean);
  const pesos = palabras.map((p) => p.length + 1);
  const total = pesos.reduce((s, p) => s + p, 0);
  let t = cue.start;
  return palabras.map((palabra, i) => {
    const fin = i === palabras.length - 1 ? cue.end : round2(t + (pesos[i] / total) * (cue.end - cue.start));
    const w = { palabra, start: round2(t), end: round2(fin) };
    t = fin;
    return w;
  });
}

/** El texto de la línea cuando se está diciendo la palabra `k`: antes en gris, la actual con saltico, después invisible. */
function lineaKaraoke(palabras, k) {
  return palabras.map((w, i) => {
    if (i > k) return `{\\alpha&HFF&}${w.palabra}`;
    const color = esClave(w.palabra) ? NARANJA : (i === k ? BLANCO : GRIS);
    const salto = i === k ? '\\fscx88\\fscy88\\t(0,110,\\fscx106\\fscy106)\\t(110,200,\\fscx100\\fscy100)' : '\\fscx100\\fscy100';
    return `{\\alpha&H00&\\1c${color}${salto}}${w.palabra}`;
  }).join(' ');
}

/** Eventos de la línea palabra por palabra de una frase. */
function eventosFrase(cue) {
  const palabras = tiemposPalabras(cue);
  return palabras.map((w, k) => `Dialogue: 1,${assTime(w.start)},${assTime(w.end)},Sub,,0,0,0,,${lineaKaraoke(palabras, k)}`);
}

/** Rectángulo con esquinas redondeadas en el dibujo vectorial de ASS (m = mover, l = línea, b = curva). */
function rectanguloRedondo(w, h, r) {
  return [
    `m ${r} 0`, `l ${w - r} 0`, `b ${w} 0 ${w} 0 ${w} ${r}`, `l ${w} ${h - r}`, `b ${w} ${h} ${w} ${h} ${w - r} ${h}`,
    `l ${r} ${h}`, `b 0 ${h} 0 ${h} 0 ${h - r}`, `l 0 ${r}`, `b 0 0 0 0 ${r} 0`
  ].join(' ');
}

/**
 * Tarjeta del dato real: número grande en naranja, qué contó y, debajo de la tarjeta, de dónde sale.
 * prueba = { start, end, numero, detalle, fuente (texto o lista de líneas), conImagen }. Con conImagen la captura real va encima (la pone
 * FFmpeg) y aquí solo se escribe la fuente.
 */
function eventosPrueba(prueba) {
  const ini = assTime(prueba.start);
  const fin = assTime(prueba.end);
  const pop = '\\fad(180,200)\\fscx85\\fscy85\\t(0,220,\\fscx100\\fscy100)';
  const cx = CARD.x + CARD.w / 2;
  const fuenteY = CARD.y + CARD.h + 20;
  const eventos = [];
  if (!prueba.conImagen) {
    eventos.push(
      `Dialogue: 2,${ini},${fin},Tarjeta,,0,0,0,,{\\an7\\pos(${CARD.x},${CARD.y})${pop}\\p1}${rectanguloRedondo(CARD.w, CARD.h, CARD.r)}{\\p0}`,
      `Dialogue: 3,${ini},${fin},Numero,,0,0,0,,{\\an8\\pos(${cx},${CARD.y + 6})${pop}}${limpiar(prueba.numero)}`,
      `Dialogue: 3,${ini},${fin},Detalle,,0,0,0,,{\\an8\\pos(${cx},${CARD.y + 248})${pop}}${limpiar(prueba.detalle)}`
    );
  }
  const lineasFuente = [].concat(prueba.fuente || []).map(limpiar).filter(Boolean).join('\\N');
  eventos.push(`Dialogue: 3,${ini},${fin},Fuente,,0,0,0,,{\\an8\\pos(${cx},${fuenteY})\\fad(180,200)}${lineasFuente}`);
  return eventos;
}

const CABECERA = [
  '[Script Info]',
  'ScriptType: v4.00+',
  `PlayResX: ${W}`,
  `PlayResY: ${H}`,
  'WrapStyle: 0',
  'ScaledBorderAndShadow: yes',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  // Una línea arriba del centro, sin caja: borde fino y sombra suave para leerse sobre cualquier fondo.
  `Style: Sub,${FUENTE},96,${BLANCO},${BLANCO},${OSCURO},&H96000000&,0,0,0,0,100,100,0,0,1,3,5,8,70,70,500,1`,
  `Style: Titular,${FUENTE},86,${BLANCO},${BLANCO},${OSCURO},&H96000000&,0,0,0,0,100,100,0,0,1,4,6,8,80,80,170,1`,
  `Style: Tarjeta,${FUENTE},20,&H10FFFFFF&,&H10FFFFFF&,&H00000000&,&H78000000&,0,0,0,0,100,100,0,0,1,0,8,7,0,0,0,1`,
  `Style: Numero,${FUENTE},230,${NARANJA},${NARANJA},&H00000000&,&H00000000&,0,0,0,0,100,100,0,0,1,0,0,8,0,0,0,1`,
  `Style: Detalle,${FUENTE_SUAVE},52,${OSCURO},${OSCURO},&H00000000&,&H00000000&,0,0,0,0,100,100,0,0,1,0,0,8,0,0,0,1`,
  `Style: Fuente,${FUENTE_SUAVE},38,&H00F0F0F0&,&H00F0F0F0&,${OSCURO},&H96000000&,0,0,0,0,100,100,0,0,1,2,3,8,0,0,0,1`,
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
];

/**
 * Archivo .ass completo. Opciones:
 *   cues: frases [{ start, end, text }] (palabra por palabra); vacío o null si los subtítulos vienen de otro lado.
 *   titular: gancho de los primeros 3 segundos (opcional). durationS: largo del video.
 *   prueba: tarjeta del dato real (opcional, ver eventosPrueba).
 */
function buildAss({ cues = [], titular = '', durationS, prueba = null } = {}) {
  const eventos = [];
  const tit = limpiar(titular);
  if (tit) {
    const fin = Math.min(TITULAR_SEGUNDOS, durationS > 0 ? durationS : TITULAR_SEGUNDOS);
    eventos.push(`Dialogue: 0,${assTime(0)},${assTime(fin)},Titular,,0,0,0,,{\\fad(0,250)}${tit}`);
  }
  for (const cue of cues || []) eventos.push(...eventosFrase(cue));
  if (prueba) eventos.push(...eventosPrueba(prueba));
  return `${[...CABECERA, ...eventos].join('\n')}\n`;
}

module.exports = {
  buildAss, assTime, esClave, tiemposPalabras, lineaKaraoke, rectanguloRedondo, limpiar,
  FUENTE, FUENTE_SUAVE, FUENTES_DIR, TITULAR_SEGUNDOS, MAX_PALABRAS, PRUEBA_SEGUNDOS, CARD
};
