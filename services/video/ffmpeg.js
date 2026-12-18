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

const ESTILO_SUBS = 'FontName=Arial,FontSize=16,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=0,Alignment=2,MarginV=70';
const ESTILO_TITULAR = 'FontName=Arial,FontSize=20,Bold=1,PrimaryColour=&H0000FFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=4,Shadow=0,Alignment=6,MarginV=30';

/** Ruta segura dentro de un filtro de FFmpeg (en Windows "C:\x" rompe el filtro si no se escapa). */
function escapeFilterPath(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function inputArgs(toma) {
  if (toma.tipo === 'foto') return ['-i', toma.path];
  if (toma.loop) return ['-stream_loop', '-1', '-t', String(toma.duration), '-i', toma.path];
  return ['-ss', String(toma.start), '-t', String(toma.duration), '-i', toma.path];
}

function tomaFilter(toma, i) {
  const base = `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
  if (toma.tipo === 'foto') {
    const frames = Math.max(1, Math.round(toma.duration * FPS));
    return `${base},zoompan=z='min(zoom+0.0007,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p[v${i}]`;
  }
  return `${base},fps=${FPS},trim=duration=${toma.duration},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`;
}

/** Argumentos de FFmpeg para el video completo. */
function buildArgs({ plan, audioPath, srtPath, titularSrtPath, output, durationS }) {
  if (!plan || plan.length === 0) throw new Error('El plan no tiene tomas.');
  const args = ['-y', '-hide_banner', '-loglevel', 'error'];
  plan.forEach((t) => args.push(...inputArgs(t)));
  const audioIndex = plan.length;
  args.push('-i', audioPath);

  const filters = plan.map(tomaFilter);
  filters.push(`${plan.map((_, i) => `[v${i}]`).join('')}concat=n=${plan.length}:v=1:a=0[cat]`);
  let last = 'cat';
  if (srtPath) {
    filters.push(`[${last}]subtitles='${escapeFilterPath(srtPath)}':force_style='${ESTILO_SUBS}'[subs]`);
    last = 'subs';
  }
  if (titularSrtPath) {
    filters.push(`[${last}]subtitles='${escapeFilterPath(titularSrtPath)}':force_style='${ESTILO_TITULAR}'[tit]`);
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

module.exports = { buildArgs, run, probeDuration, escapeFilterPath, W, H, FPS };
