const { spawn: nodeSpawn, execFile: nodeExecFile } = require('node:child_process');

/**
 * Arma y corre el comando de FFmpeg que convierte las tomas + la voz + los subtítulos en un video vertical.
 *
 * En fácil: FFmpeg es el "editor de video por comandos" (gratis). Aquí le decimos: corta estos pedazos, ponlos de
 * pie (1080×1920, como un Reel o un TikTok), pega uno detrás del otro, ponle la voz, los subtítulos abajo y el
 * titular arriba.
 *
 * Técnico: un solo `filter_complex` con scale+crop por toma, zoompan para fotos, concat, y dos filtros `subtitles`
 * (libass). `buildArgs` es puro y se prueba sin FFmpeg; `run` y `probeDuration` son la frontera con el sistema.
 */

const W = 1080;
const H = 1920;
const FPS = 30;

// Letra Poppins (assets/fuentes, licencia OFL): moderna y redonda como la de los reels que enganchan (ADR-053).
const FUENTE_SUBS = 'Poppins ExtraBold';
const ESTILO_SUBS = 'FontName=Poppins ExtraBold,FontSize=16,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=0,Alignment=2,MarginV=70';
// Con personaje los subtítulos van en la mitad de la pantalla (Alignment=10 en el estilo SSA viejo que usa libass
// para SRT) para que no tapen al león, que va abajo.
const ESTILO_SUBS_PERSONAJE = 'FontName=Poppins ExtraBold,FontSize=16,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=0,Alignment=10,MarginV=0';
// ADR-053: Lion más grande (antes 620) para que llene la pantalla como en los reels que enganchan.
const PERSONAJE_TAM = 720;
const ESTILO_TITULAR = 'FontName=Poppins ExtraBold,FontSize=20,Bold=1,PrimaryColour=&H0000FFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=4,Shadow=0,Alignment=6,MarginV=30';

/** Ruta segura dentro de un filtro de FFmpeg (en Windows "C:\x" rompe el filtro si no se escapa). */
function escapeFilterPath(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function inputArgs(toma) {
  if (toma.tipo === 'foto') return ['-i', toma.path];
  if (toma.loop) return ['-stream_loop', '-1', '-t', String(toma.duration), '-i', toma.path];
  return ['-ss', String(toma.start), '-t', String(toma.duration), '-i', toma.path];
}

// Johan, 20 dic 2026: "que cambie cada 3 segundos para que la gente no se aburra y esté muy colorido".
// Saturación 1,5 y un poco más de contraste: colores vivos sin que la piel se vea naranja. 1 = sin cambio.
const SATURACION = 1.5;

/** Saturación válida: un número entre 0 y 3; si no, la de por defecto. */
function saturacionDe(valor) {
  const n = Number(valor);
  return valor !== undefined && valor !== null && valor !== '' && Number.isFinite(n) && n >= 0 && n <= 3 ? n : SATURACION;
}

function colorFilter(saturacion) {
  return saturacion === 1 ? '' : `,eq=saturation=${saturacion}:contrast=1.06`;
}

// ADR-053: cada toma de video se acerca despacio (6 % en toda la toma), como la cámara de los reels que enganchan.
// Las fotos ya tenían su zoom lento con zoompan.
const ZOOM_TOMA = 0.06;

/** Acercamiento lento de una toma de video: se agranda un poco cada cuadro y se recorta al centro. */
function zoomLento(duration) {
  const d = Math.max(0.1, Number(duration) || 0.1);
  const f = `(1+${ZOOM_TOMA}*min(t/${d},1))`;
  return `scale=w='2*trunc(${W / 2}*${f})':h='2*trunc(${H / 2}*${f})':eval=frame,crop=${W}:${H}`;
}

function tomaFilter(toma, i, saturacion = SATURACION) {
  const base = `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1${colorFilter(saturacion)}`;
  if (toma.tipo === 'foto') {
    const frames = Math.max(1, Math.round(toma.duration * FPS));
    return `${base},zoompan=z='min(zoom+0.0007,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p[v${i}]`;
  }
  return `${base},fps=${FPS},trim=duration=${toma.duration},setpts=PTS-STARTPTS,${zoomLento(toma.duration)},setsar=1,format=yuv420p[v${i}]`;
}

/** `:fontsdir='...'` para que libass encuentre Poppins aunque no esté instalada en el equipo. */
function fontsdirDe(fuentesDir) {
  return fuentesDir ? `:fontsdir='${escapeFilterPath(fuentesDir)}'` : '';
}

// Captura real del dato (ADR-053): va en el lugar de la tarjeta, 860 de ancho, mientras se dice el número.
const PRUEBA_X = 110;
const PRUEBA_Y = 650;
const PRUEBA_ANCHO = 860;

/** Tramos en que el personaje "habla": abre y cierra la boca cada 0,15 s dentro de cada tramo. */
function enableHabla(habla) {
  const tramos = (habla || []).map((h) => `between(t,${h.start},${h.end})`);
  if (tramos.length === 0) return '0';
  return `(${tramos.join('+')})*lt(mod(t,0.3),0.15)`;
}

// Lección del primer video (21 dic 2026, ADR-030): algo se mueve desde el segundo 0. Lion da saltos grandes en el
// primer segundo y medio y después se queda con el rebote suave de siempre.
const SALTO_INICIAL_S = 1.5;
const SALTO_INICIAL_PX = 90;

/**
 * Filtros del personaje: la pose cerrada siempre, rebotando suave (con saltos grandes al empezar); la abierta encima
 * solo mientras habla.
 * Devuelve las entradas extra y los filtros, que se encadenan después de las tomas.
 */
function personajeFilters(personaje, firstIndex, from) {
  const t = PERSONAJE_TAM;
  const y = `H-h-40-12*abs(sin(t*2.2))-${SALTO_INICIAL_PX}*abs(sin(t*8))*max(0,1-t/${SALTO_INICIAL_S})`;
  const x = '(W-w)/2';
  return {
    inputs: ['-loop', '1', '-i', personaje.cerrada, '-loop', '1', '-i', personaje.abierta],
    filters: [
      `[${firstIndex}:v]scale=${t}:${t},format=rgba[pc]`,
      `[${firstIndex + 1}:v]scale=${t}:${t},format=rgba[pa]`,
      `[${from}][pc]overlay=x='${x}':y='${y}':shortest=1[p1]`,
      `[p1][pa]overlay=x='${x}':y='${y}':shortest=1:enable='${enableHabla(personaje.habla)}'[p2]`
    ],
    last: 'p2'
  };
}

/**
 * Argumentos de FFmpeg para el video completo. personaje = { cerrada, abierta, habla: [{start,end}] } opcional.
 * assPath: subtítulos palabra por palabra, titular de 3 s y tarjeta del dato real (subtitulosAss.js). srtPath queda
 * para los subtítulos que saca Whisper de la voz grabada. fuentesDir: carpeta de Poppins. pruebaImagen =
 * { imagen, start, end }: captura real del dato encima del video en esos segundos.
 */
function buildArgs({ plan, audioPath, srtPath, titularSrtPath, assPath, fuentesDir, pruebaImagen, output, durationS, personaje, saturacion = SATURACION }) {
  if (!plan || plan.length === 0) throw new Error('El plan no tiene tomas.');
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  plan.forEach((t) => args.push(...inputArgs(t)));
  const audioIndex = plan.length;
  args.push('-i', audioPath);

  const filters = plan.map((t, i) => tomaFilter(t, i, saturacionDe(saturacion)));
  filters.push(`${plan.map((_, i) => `[v${i}]`).join('')}concat=n=${plan.length}:v=1:a=0[cat]`);
  let last = 'cat';
  if (personaje) {
    const p = personajeFilters(personaje, audioIndex + 1, last);
    args.push(...p.inputs);
    filters.push(...p.filters);
    last = p.last;
  }
  if (pruebaImagen && pruebaImagen.imagen) {
    const idx = audioIndex + 1 + (personaje ? 2 : 0);
    args.push('-loop', '1', '-i', pruebaImagen.imagen);
    filters.push(`[${idx}:v]scale=${PRUEBA_ANCHO}:-2,format=rgba[cap]`);
    filters.push(`[${last}][cap]overlay=x=${PRUEBA_X}:y=${PRUEBA_Y}:shortest=1:enable='between(t,${pruebaImagen.start},${pruebaImagen.end})'[prueba]`);
    last = 'prueba';
  }
  if (srtPath) {
    filters.push(`[${last}]subtitles='${escapeFilterPath(srtPath)}'${fontsdirDe(fuentesDir)}:force_style='${personaje ? ESTILO_SUBS_PERSONAJE : ESTILO_SUBS}'[subs]`);
    last = 'subs';
  }
  if (assPath) {
    filters.push(`[${last}]subtitles='${escapeFilterPath(assPath)}'${fontsdirDe(fuentesDir)}[ass]`);
    last = 'ass';
  }
  if (titularSrtPath) {
    filters.push(`[${last}]subtitles='${escapeFilterPath(titularSrtPath)}'${fontsdirDe(fuentesDir)}:force_style='${ESTILO_TITULAR}'[tit]`);
    last = 'tit';
  }
  args.push('-filter_complex', filters.join(';'));
  args.push('-map', `[${last}]`, '-map', `${audioIndex}:a`);
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', String(FPS));
  args.push('-c:a', 'aac', '-b:a', '128k');
  if (durationS) args.push('-t', String(durationS));
  args.push('-movflags', '+faststart', output);
  return args;
}

/**
 * Mezcla una canción libre de derechos bajita debajo del audio del video (para YouTube, ADR-017). El video no se
 * vuelve a codificar (-c:v copy); la canción se corta al largo del video.
 */
function buildMusicArgs({ video, musica, salida, volumen = 0.15 }) {
  if (!video || !musica || !salida) throw new Error('Para la música faltan el video, la canción o la salida.');
  const vol = Math.min(Math.max(Number(volumen) || 0.15, 0.01), 1);
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-i', video, '-stream_loop', '-1', '-i', musica,
    '-filter_complex', `[1:a]volume=${vol}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0[a]`,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', salida
  ];
}

const GANCHO_FRANJA_ALTO = 640;

/**
 * Versión de prueba de un video: tapa el titular de arriba durante los primeros segundos con una franja oscura y pone
 * ahí otro gancho (para los reels de prueba, ADR-017). El audio no se toca.
 */
function buildGanchoArgs({ video, ganchoSrtPath, salida, segundos = 3, fuentesDir }) {
  if (!video || !ganchoSrtPath || !salida) throw new Error('Para la versión de prueba faltan el video, el gancho o la salida.');
  const s = Number(segundos) > 0 ? Number(segundos) : 3;
  return [
    '-y', '-hide_banner', '-loglevel', 'error', '-i', video,
    '-filter_complex', `[0:v]drawbox=x=0:y=0:w=iw:h=${GANCHO_FRANJA_ALTO}:color=black@1:t=fill:enable='between(t,0,${s})',`
      + `subtitles='${escapeFilterPath(ganchoSrtPath)}'${fontsdirDe(fuentesDir)}:force_style='${ESTILO_TITULAR}'[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', salida
  ];
}

/** Corre un binario (ffmpeg por defecto) y rechaza con el error que imprimió. */
function run(args, { bin = process.env.FFMPEG_PATH || 'ffmpeg', spawn = nodeSpawn } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (error) => reject(new Error(`No se pudo correr ${bin}: ${error.message}. ¿Está instalado FFmpeg?`)));
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${bin} terminó con código ${code}: ${stderr.trim().slice(-500)}`))));
  });
}

/** Duración de un archivo en segundos con ffprobe. null si no se puede leer (p. ej. una foto). */
function probeDuration(file, { bin = process.env.FFPROBE_PATH || 'ffprobe', execFile = nodeExecFile } = {}) {
  return new Promise((resolve) => {
    execFile(bin, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], (error, stdout) => {
      const n = Number(String(stdout || '').trim());
      resolve(!error && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null);
    });
  });
}

/**
 * ¿El video suena de verdad? Muchos salen con una pista de audio en silencio total, así que no basta con que tenga
 * pista: se mide el volumen máximo (volumedetect). Si no se puede leer, se toma como mudo.
 */
function probeSonido(file, { bin = process.env.FFMPEG_PATH || 'ffmpeg', execFile = nodeExecFile, minimoDb = -60 } = {}) {
  return new Promise((resolve) => {
    execFile(bin, ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], (error, _stdout, stderr) => {
      const m = /max_volume:\s*(-?[\d.]+) dB/.exec(String(stderr || ''));
      resolve(!error && !!m && Number(m[1]) > minimoDb);
    });
  });
}

module.exports = { probeSonido, zoomLento, ZOOM_TOMA, FUENTE_SUBS, buildArgs, saturacionDe, SATURACION, buildMusicArgs, buildGanchoArgs, run, probeDuration, escapeFilterPath, enableHabla, W, H, FPS, PERSONAJE_TAM, SALTO_INICIAL_S, SALTO_INICIAL_PX };
