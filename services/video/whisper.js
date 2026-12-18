const nodeFs = require('node:fs');
const path = require('node:path');

/**
 * Subtítulos desde la voz grabada con Whisper (gratis, corre en el PC).
 *
 * En fácil: cuando la voz es tuya y grabada, Whisper "escucha" el audio y escribe lo que dijiste con los tiempos
 * exactos, así los subtítulos quedan sincronizados. Si Whisper no está instalado, se usan los subtítulos del texto
 * repartidos en el tiempo (menos exactos, pero sirven).
 *
 * Técnico: llama al CLI de openai-whisper indicado en WHISPER_CMD (p. ej. "whisper") con salida SRT.
 */

function whisperEnabled(env = process.env) {
  return Boolean(env.WHISPER_CMD);
}

async function transcribeToSrt(audioPath, dir, { env = process.env, run, fs = nodeFs } = {}) {
  if (!whisperEnabled(env)) return null;
  await run([audioPath, '--language', 'Spanish', '--model', env.WHISPER_MODEL || 'small', '--output_format', 'srt', '--output_dir', dir], { bin: env.WHISPER_CMD });
  const srt = path.join(dir, `${path.basename(audioPath, path.extname(audioPath))}.srt`);
  if (!fs.existsSync(srt)) throw new Error('Whisper terminó pero no dejó el archivo de subtítulos.');
  return srt;
}

module.exports = { transcribeToSrt, whisperEnabled };
