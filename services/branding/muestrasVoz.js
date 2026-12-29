const nodeFs = require('node:fs');
const path = require('node:path');
const { cargarFicha } = require('./ficha');
const voice = require('../video/voice');

/**
 * Muestras de voz de Lion: el mismo texto leído con la voz de la ficha y sus alternativas, para que Johan escoja
 * escuchando (18 dic 2026: "busca una voz que dé autoridad para la venta").
 *
 * En fácil: deja 4 audios cortos en data/videos/muestras-voz/, uno por voz, diciendo lo mismo. Los escuchas y
 * escoges. Usa la cuota gratis de Google Text-to-Speech (unos 200 caracteres por voz).
 *
 * Técnico: reutiliza vozGoogle de services/video/voice.js con GOOGLE_TTS_VOZ cambiado por cada voz. Falla cerrado
 * igual que la voz del video: sin ALLOW_REAL_AI=1 o sin GOOGLE_TTS_API_KEY no llama a nadie y dice por qué.
 */

const TEXTO = 'Hola, soy Lion. Son las nueve de la noche y tu cliente te escribe para pedir una cita. '
  + 'Si nadie contesta, se va con otro. Yo contesto por ti y le dejo la cita lista. Síguenos para aprender más y comenta CITAS.';

function vocesDeMuestra(ficha) {
  const v = ficha.vozTTS;
  if (!v) return [voice.GOOGLE_VOZ_DEFECTO];
  return [v.nombre, ...(v.alternativas || [])];
}

async function generarMuestras({ env = process.env, dir = 'data/videos/muestras-voz', texto = TEXTO } = {}, deps = {}) {
  const d = { fs: nodeFs, fetchImpl: globalThis.fetch, probe: async () => null, sintetizar: voice.vozGoogle, ...deps };
  const razon = voice.razonGoogleApagada(env);
  if (razon) return { success: false, error: razon };
  const { ficha } = cargarFicha({ env, fs: d.fs });
  d.fs.mkdirSync(dir, { recursive: true });
  const archivos = [];
  for (const nombre of vocesDeMuestra(ficha)) {
    const carpeta = path.join(dir, nombre);
    d.fs.mkdirSync(carpeta, { recursive: true });
    try {
      const r = await d.sintetizar({ texto, dir: carpeta }, { fs: d.fs, probe: d.probe, env: { ...env, GOOGLE_TTS_VOZ: nombre }, fetchImpl: d.fetchImpl });
      const destino = path.join(dir, `${nombre}.mp3`);
      d.fs.renameSync(r.path, destino);
      archivos.push({ voz: nombre, archivo: destino });
    } catch (error) {
      archivos.push({ voz: nombre, error: error.message });
    }
  }
  return { success: archivos.some((a) => a.archivo), data: { archivos, recomendada: vocesDeMuestra(ficha)[0] } };
}

function formatMuestras(r) {
  if (!r.success && !r.data) return `🎙️ No hice las muestras: ${r.error}`;
  const lineas = ['🎙️ Muestras de voz de Lion (mismo texto):'];
  for (const a of r.data.archivos) {
    lineas.push(a.archivo ? `• ${a.voz}${a.voz === r.data.recomendada ? ' (la de la ficha)' : ''}: ${a.archivo}` : `• ${a.voz}: no salió (${a.error})`);
  }
  lineas.push('Para cambiarla: GOOGLE_TTS_VOZ en el .env, o "vozTTS" en data/archivo/ficha-personaje.json.');
  return lineas.join('\n');
}

module.exports = { generarMuestras, formatMuestras, vocesDeMuestra, TEXTO };
