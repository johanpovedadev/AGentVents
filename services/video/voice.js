const nodeFs = require('node:fs');
const path = require('node:path');
const { estimateSpeechSeconds } = require('./plan');

/**
 * La voz del video. Tres opciones, de la más barata a la que cuesta:
 *
 *   - simulada (por defecto): una pista en silencio del largo que tendría el texto leído. Sirve para probar el
 *     armado completo sin grabar ni pagar nada.
 *   - grabada: un audio que Johan grabó en el celular (opción A del plan, $0).
 *   - clonada: ElevenLabs lee el texto con la voz clonada de Johan (opción B, unos USD 6 al mes). Gasta plata, así
 *     que solo corre con ALLOW_REAL_AI=1 y las llaves ELEVENLABS_API_KEY y ELEVENLABS_VOICE_ID en el .env, que pone
 *     Johan cuando lo decida.
 */

const VOCES = ['simulada', 'grabada', 'clonada'];
const ELEVENLABS_URL = 'https://api.elevenlabs.io/v1/text-to-speech';

async function vozSimulada({ texto, dir }, { run }) {
  const durationS = estimateSpeechSeconds(texto);
  const out = path.join(dir, 'voz_simulada.m4a');
  await run(['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', String(durationS), '-c:a', 'aac', out]);
  return { path: out, durationS, voz: 'simulada' };
}

async function vozGrabada({ audio }, { fs, probe }) {
  if (!audio || !fs.existsSync(audio)) throw new Error(`No encuentro el audio grabado: ${audio || '(falta --audio)'}`);
  const durationS = await probe(audio);
  if (!durationS) throw new Error(`No pude leer la duración del audio ${audio}.`);
  return { path: audio, durationS, voz: 'grabada' };
}

function razonClonadaApagada(env) {
  if (env.ALLOW_REAL_AI !== '1') return 'La voz clonada gasta plata: solo corre con ALLOW_REAL_AI=1, cuando Johan lo decida.';
  if (!env.ELEVENLABS_API_KEY || !env.ELEVENLABS_VOICE_ID) return 'Faltan ELEVENLABS_API_KEY y ELEVENLABS_VOICE_ID en el .env.';
  return null;
}

async function vozClonada({ texto, dir }, { fs, probe, env, fetchImpl }) {
  const razon = razonClonadaApagada(env);
  if (razon) throw new Error(razon);
  const response = await fetchImpl(`${ELEVENLABS_URL}/${encodeURIComponent(env.ELEVENLABS_VOICE_ID)}`, {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text: texto, model_id: env.ELEVENLABS_MODEL || 'eleven_multilingual_v2' })
  });
  if (!response.ok) throw new Error(`ElevenLabs respondió HTTP ${response.status}.`);
  const out = path.join(dir, 'voz_clonada.mp3');
  fs.writeFileSync(out, Buffer.from(await response.arrayBuffer()));
  const durationS = (await probe(out)) || estimateSpeechSeconds(texto);
  return { path: out, durationS, voz: 'clonada' };
}

/** Prepara la voz según la opción y devuelve { path, durationS, voz }. */
async function prepareVoice({ voz = 'simulada', texto, audio, dir }, deps) {
  const d = { fs: nodeFs, env: process.env, fetchImpl: globalThis.fetch, ...deps };
  if (!VOCES.includes(voz)) throw new Error(`Voz desconocida: ${voz}. Opciones: ${VOCES.join(', ')}.`);
  if (voz !== 'grabada' && !String(texto || '').trim()) throw new Error('Falta el texto que dice la voz.');
  if (voz === 'grabada') return vozGrabada({ audio }, d);
  if (voz === 'clonada') return vozClonada({ texto, dir }, d);
  return vozSimulada({ texto, dir }, d);
}

module.exports = { prepareVoice, razonClonadaApagada, VOCES };
