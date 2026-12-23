const path = require('node:path');
const plan = require('../video/plan');
const { W, H, FPS, escapeFilterPath } = require('../video/ffmpeg');

/**
 * Los 6 estilos de Lion para el salón de pruebas (ADR-028).
 *
 * En fácil: es el mismo video (la misma voz y el mismo guion) vestido de 6 maneras distintas, como ponerle a una foto
 * 6 filtros diferentes. Así, cuando uno de los 6 saca más vistas que los demás, sabes que fue por cómo se ve y no por
 * lo que dice. Todos llevan el MISMO gancho arriba en los primeros 3 segundos, en el mismo lugar.
 *
 *   - vector:  colores planos, como un dibujo de vector.
 *   - comic:   colores fuertes con contorno negro, como una tira cómica.
 *   - pizarra: líneas de tiza blanca sobre un tablero verde.
 *   - pixel:   cuadritos grandes, como un videojuego viejo.
 *   - chat:    una conversación de WhatsApp con Lion: cada frase llega como un mensaje.
 *   - texto:   solo letras grandes, una frase a la vez, sin Lion.
 *
 * Técnico: los 4 primeros son filtros de FFmpeg sobre el video maestro ("looks": posterizado con lutrgb, bordes con
 * edgedetect, pixelado con scale+neighbor). Chat y texto se arman de cero con un fondo de color y subtítulos .ass
 * (libass), con el audio del maestro y su texto. Todo gratis, sin IA y sin Python: solo FFmpeg, que el servidor ya
 * necesita para la oficina. Estas funciones son puras (solo arman argumentos y texto) y se prueban sin FFmpeg.
 * Para recordarlo: "un guion, seis disfraces".
 */

const ESTILOS = ['vector', 'comic', 'pizarra', 'pixel', 'chat', 'texto'];

const NOMBRES = {
  vector: 'Vector plano',
  comic: 'Cómic',
  pizarra: 'Pizarra',
  pixel: 'Pixel art',
  chat: 'Chat de WhatsApp',
  texto: 'Solo texto'
};

const GANCHO_SEGUNDOS = 3;
const GANCHO_ALTO = 640;

// Niveles de color para el posterizado: cuantos menos, más "plano" se ve.
function posterizar(niveles) {
  const paso = Math.round(255 / niveles);
  const e = `floor(val/${paso})*${paso}+${Math.round(paso / 2)}`;
  return `lutrgb=r='${e}':g='${e}':b='${e}'`;
}

/** Filtro de cada "look" sobre el video maestro: de [0:v] a [look]. */
const LOOKS = {
  vector: `[0:v]scale=${W}:${H},setsar=1,smartblur=lr=3:ls=-0.8:lt=-10,${posterizar(5)},eq=saturation=1.35[look]`,
  // Contorno negro: los bordes (edgedetect) son la transparencia de una capa negra encima del color posterizado.
  // format=gbrp ANTES de split: si no, FFmpeg les pasa a las dos ramas el formato gris del detector de bordes.
  comic: `[0:v]scale=${W}:${H},setsar=1,format=gbrp,split[c1][c2];[c2]edgedetect=low=0.1:high=0.3,format=gray[borde];`
    + `color=c=black:s=${W}x${H}:r=${FPS}[negro];[negro][borde]alphamerge[lineas];`
    + `[c1]${posterizar(4)},eq=saturation=1.6:contrast=1.15[color];[color][lineas]overlay=shortest=1,format=yuv420p[look]`,
  pizarra: `[0:v]scale=${W}:${H},setsar=1,edgedetect=low=0.08:high=0.2,lutrgb=r='20+val*0.85':g='55+val*0.78':b='35+val*0.8',format=yuv420p[look]`,
  pixel: `[0:v]scale=135:240:flags=area,scale=${W}:${H}:flags=neighbor,setsar=1[look]`
};

// --- .ass (subtítulos con posición y estilo; los lee libass dentro de FFmpeg) ---

function assTiempo(s) {
  const cs = Math.max(0, Math.round(Number(s) * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const seg = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** Texto seguro para .ass: sin llaves (son comandos), sin barras invertidas y en una sola línea. */
function assTexto(t) {
  return String(t || '').replace(/[{}]/g, '').replace(/\\/g, '/').replace(/\s*\r?\n\s*/g, ' ').trim();
}

/** Parte un texto en renglones de máximo `ancho` letras, sin cortar palabras. */
function renglones(texto, ancho) {
  const out = [];
  let actual = '';
  for (const p of String(texto || '').split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (prueba.length > ancho && actual) {
      out.push(actual);
      actual = p;
    } else actual = prueba;
  }
  if (actual) out.push(actual);
  return out;
}

// Colores de .ass: &HAABBGGRR (al revés que en la web).
const ESTILOS_ASS = {
  Gancho: 'Arial,78,&H0000FFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,6,0,8,60,60,150,1',
  Cabecera: 'Arial,46,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
  Escribiendo: 'Arial,32,&H00DCF0C8,&H000000FF,&H00000000,&H00000000,0,-1,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
  Burbuja: 'Arial,58,&H00202020,&H000000FF,&H00FFFFFF,&H00FFFFFF,0,0,0,0,100,100,0,0,3,24,0,1,0,0,0,1',
  Grande: 'Arial,96,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,90,90,0,1'
};

function assCabecera(estilos) {
  const lineas = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding'
  ];
  for (const e of estilos) lineas.push(`Style: ${e},${ESTILOS_ASS[e]}`);
  lineas.push('', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text');
  return lineas;
}

function evento(capa, ini, fin, estilo, texto) {
  return `Dialogue: ${capa},${assTiempo(ini)},${assTiempo(fin)},${estilo},,0,0,0,,${texto}`;
}

function cerrar(lineas) {
  return `${lineas.join('\n')}\n`;
}

/** El gancho: arriba, amarillo, los primeros 3 segundos. Igual en los 6 estilos para que la prueba sea justa. */
function eventoGancho(gancho, segundos = GANCHO_SEGUNDOS) {
  const texto = renglones(gancho, 24).map(assTexto).join('\\N');
  return evento(5, 0, segundos, 'Gancho', `{\\fad(0,150)}${texto}`);
}

/** Frases del video para chat: una por oración, con el tiempo repartido por su largo (después del gancho). */
function frasesChat(texto, duracionS, desde = GANCHO_SEGUNDOS) {
  const oraciones = String(texto || '').replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g) || [];
  const limpias = oraciones.map((o) => o.trim()).filter(Boolean);
  if (!limpias.length) return [];
  const total = limpias.reduce((s, o) => s + o.length, 0);
  const libre = Math.max(1, duracionS - desde);
  let t = desde;
  return limpias.map((o, i) => {
    const fin = i === limpias.length - 1 ? duracionS : Math.round((t + (o.length / total) * libre) * 100) / 100;
    const cue = { start: Math.round(t * 100) / 100, end: fin, text: o };
    t = fin;
    return cue;
  });
}

const BURBUJA_RENGLON = 72;
const BURBUJA_ESPACIO = 78;
const BURBUJA_BASE = 1760;
const BURBUJAS_VISIBLES = 5;
const BURBUJA_TOPE = 260;

/**
 * .ass del estilo chat: cabecera verde con "Lion · escribiendo…", y las frases llegan como mensajes de Lion. Se ven
 * las últimas 5, apiladas de abajo hacia arriba, como en WhatsApp.
 */
function assChat({ texto, duracionS, gancho, negocio = 'Lion · tu asistente de citas' }) {
  const lineas = assCabecera(['Gancho', 'Cabecera', 'Escribiendo', 'Burbuja']);
  // La cabecera aparece cuando se va el gancho, para no montarse encima de él.
  lineas.push(evento(1, GANCHO_SEGUNDOS, duracionS, 'Cabecera', `{\\pos(210,62)}${assTexto(negocio)}`));
  lineas.push(evento(1, GANCHO_SEGUNDOS, duracionS, 'Escribiendo', '{\\pos(210,124)}escribiendo…'));
  const cues = frasesChat(texto, duracionS);
  cues.forEach((cue, i) => {
    const fin = i + 1 < cues.length ? cues[i + 1].start : duracionS;
    let y = BURBUJA_BASE;
    for (let j = i; j >= Math.max(0, i - BURBUJAS_VISIBLES + 1); j -= 1) {
      const filas = renglones(cues[j].text, 26);
      const anim = j === i ? '\\fad(120,0)' : '';
      lineas.push(evento(2, cue.start, fin, 'Burbuja', `{\\pos(70,${y})${anim}}${filas.map(assTexto).join('\\N')}`));
      y -= filas.length * BURBUJA_RENGLON + BURBUJA_ESPACIO;
      if (y < BURBUJA_TOPE) break;
    }
  });
  if (gancho) lineas.push(eventoGancho(gancho));
  return cerrar(lineas);
}

/** .ass del estilo texto: una frase corta a la vez, grande y centrada, con la palabra más larga en amarillo. */
function assTextoGrande({ texto, duracionS, gancho }) {
  const lineas = assCabecera(['Gancho', 'Grande']);
  const cues = plan.cuesFromText(texto, Math.max(1, duracionS - GANCHO_SEGUNDOS), { maxWords: 4 })
    .map((c) => ({ ...c, start: c.start + GANCHO_SEGUNDOS, end: c.end + GANCHO_SEGUNDOS }));
  for (const c of cues) {
    const palabras = c.text.split(/\s+/);
    const larga = palabras.reduce((a, b) => (b.length > a.length ? b : a), '');
    const conAcento = palabras.map((p) => (p === larga ? `{\\c&H0000D4FF&}${assTexto(p)}{\\c&H00FFFFFF&}` : assTexto(p))).join(' ');
    lineas.push(evento(1, c.start, c.end, 'Grande', `{\\fad(100,0)}${conAcento}`));
  }
  if (gancho) lineas.push(eventoGancho(gancho));
  return cerrar(lineas);
}

/** .ass para los looks: solo el gancho arriba (las frases ya vienen dentro del video maestro). */
function assLook({ gancho }) {
  const lineas = assCabecera(['Gancho']);
  if (gancho) lineas.push(eventoGancho(gancho));
  return cerrar(lineas);
}

/** El .ass que le toca a cada estilo. */
function assPara({ estilo, texto, duracionS, gancho }) {
  if (estilo === 'chat') return assChat({ texto, duracionS, gancho });
  if (estilo === 'texto') return assTextoGrande({ texto, duracionS, gancho });
  return assLook({ gancho });
}

const SALIDA = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'];

/**
 * Argumentos de FFmpeg para una versión. avatar = la pose de Lion para la foto del chat.
 * El audio siempre es el del maestro (la misma voz en las 6 versiones).
 */
function buildEstiloArgs({ estilo, maestro, assPath, salida, duracionS, avatar }) {
  if (!ESTILOS.includes(estilo)) throw new Error(`No conozco el estilo "${estilo}". Puedo: ${ESTILOS.join(', ')}.`);
  if (!maestro || !assPath || !salida || !(Number(duracionS) > 0)) throw new Error('Para armar la versión faltan el video maestro, los subtítulos, la salida o la duración.');
  const ass = `subtitles='${escapeFilterPath(assPath)}'`;
  const dur = String(duracionS);
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (LOOKS[estilo]) {
    // Franja negra arriba mientras dura el gancho, como en los reels de prueba de siempre.
    args.push('-i', maestro, '-filter_complex',
      `${LOOKS[estilo]};[look]drawbox=x=0:y=0:w=iw:h=${GANCHO_ALTO}:color=black@1:t=fill:enable='between(t,0,${GANCHO_SEGUNDOS})',${ass}[v]`,
      '-map', '[v]', '-map', '0:a?');
  } else if (estilo === 'chat') {
    if (!avatar) throw new Error('El estilo chat necesita la foto de Lion (assets/personajes/leon/cerrada.png).');
    args.push('-f', 'lavfi', '-i', `color=c=0xECE5DD:s=${W}x${H}:r=${FPS}:d=${dur}`, '-i', maestro, '-loop', '1', '-i', avatar,
      '-filter_complex',
      `[0:v]drawbox=x=0:y=0:w=iw:h=180:color=0x1F7A5A:t=fill[fondo];[2:v]scale=140:140,format=rgba[cara];`
      + `[fondo][cara]overlay=x=40:y=20:shortest=1,drawbox=x=0:y=0:w=iw:h=${GANCHO_ALTO}:color=0x0F1B14@1:t=fill:enable='between(t,0,${GANCHO_SEGUNDOS})',${ass}[v]`,
      '-map', '[v]', '-map', '1:a?');
  } else {
    args.push('-f', 'lavfi', '-i', `color=c=0x121626:s=${W}x${H}:r=${FPS}:d=${dur}`, '-i', maestro,
      '-filter_complex', `[0:v]${ass}[v]`, '-map', '[v]', '-map', '1:a?');
  }
  args.push(...SALIDA, '-t', dur, salida);
  return args;
}

/**
 * Mosaico para Telegram: las versiones lado a lado (3 por fila), los primeros 8 segundos, sin audio. Así ves de un
 * vistazo los 6 estilos (o los ganchos) antes de dar ✅.
 */
function buildMosaicoArgs({ videos, salida, segundos = 8 }) {
  const lista = (videos || []).slice(0, 6);
  if (lista.length < 2 || !salida) throw new Error('El mosaico necesita al menos 2 videos y la salida.');
  const ancho = 360;
  const alto = 640;
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  lista.forEach((v) => args.push('-t', String(segundos), '-i', v));
  const escalas = lista.map((_, i) => `[${i}:v]scale=${ancho}:${alto},setsar=1,fps=${FPS}[m${i}]`);
  const layout = lista.map((_, i) => `${(i % 3) * ancho}_${Math.floor(i / 3) * alto}`).join('|');
  args.push('-filter_complex', `${escalas.join(';')};${lista.map((_, i) => `[m${i}]`).join('')}xstack=inputs=${lista.length}:layout=${layout}:fill=black[v]`,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', salida);
  return args;
}

/** Nombre corto de la versión (Jarvis corta los botones a 64 letras). */
function nombreVersion(experimentoId, n, estilo, ganchoId) {
  const g = String(ganchoId || 'original').replace(/[^a-z0-9]+/gi, '-').slice(0, 14);
  return `salon-${experimentoId}-${n}-${estilo}-${g}.mp4`;
}

function avatarPorDefecto() {
  return path.join(__dirname, '..', '..', 'assets', 'personajes', 'leon', 'cerrada.png');
}

module.exports = {
  ESTILOS, NOMBRES, GANCHO_SEGUNDOS, LOOKS,
  assPara, assChat, assTextoGrande, assLook, assTiempo, assTexto, renglones, frasesChat,
  buildEstiloArgs, buildMosaicoArgs, nombreVersion, avatarPorDefecto
};
