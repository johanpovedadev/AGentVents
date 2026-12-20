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
 *   - google: Google Cloud Text-to-Speech lee el texto con una voz ya hecha (decisión de Johan, 18 dic 2026: es la
 *     voz del león). La voz por defecto es la de la ficha de Lion, es-US-Chirp3-HD-Orus (masculina y firme, español latino; Google no tiene voces
 *     es-CO). Cuota gratis mensual de Google; también solo corre con ALLOW_REAL_AI=1 y GOOGLE_TTS_API_KEY en el .env.
 */

const VOCES = ['simulada', 'grabada', 'clonada', 'google'];
const ELEVENLABS_URL = 'https://api.elevenlabs.io/v1/text-to-speech';
const GOOGLE_TTS_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';
// Voz de Lion (Johan, 18 dic 2026: "una que dé autoridad"). La ficha del personaje la puede cambiar; el .env manda.
const GOOGLE_VOZ_DEFECTO = 'es-US-Chirp3-HD-Orus';

function vozDeLaFicha(env) {
  const { cargarFicha } = require('../branding/ficha');
  const { ficha } = cargarFicha({ env });
  return ficha.vozTTS && ficha.vozTTS.nombre;
}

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

/**
 * ALLOW_REAL_TTS=1 prende SOLO la voz de Google (no el guion con Gemini ni nada más). Lo pone la oficina de Oracle en su
 * tarea de PM2 (ADR-027) para que el video salga con voz sin paso manual. Las pruebas nunca lo ponen: usan fetch falso.
 */
function vozRealPermitida(env) {
  return env.ALLOW_REAL_AI === '1' || env.ALLOW_REAL_TTS === '1';
}

function razonGoogleApagada(env) {
  if (!vozRealPermitida(env)) return 'La voz de Google usa la cuota de tu cuenta: solo corre con ALLOW_REAL_AI=1 o ALLOW_REAL_TTS=1.';
  if (!env.GOOGLE_TTS_API_KEY) return 'Falta GOOGLE_TTS_API_KEY en el .env (llave de API con Text-to-Speech activado).';
  return null;
}

/** El código de idioma sale del nombre de la voz: "es-US-Chirp3-HD-Charon" → "es-US". */
function idiomaDeVoz(nombre) {
  const m = /^([a-z]{2,3}-[A-Z]{2})-/.exec(String(nombre || ''));
  return m ? m[1] : 'es-US';
}

async function vozGoogle({ texto, dir }, { fs, probe, env, fetchImpl }) {
  const razon = razonGoogleApagada(env);
  if (razon) throw new Error(razon);
  const nombre = env.GOOGLE_TTS_VOZ || vozDeLaFicha(env) || GOOGLE_VOZ_DEFECTO;
  const response = await fetchImpl(GOOGLE_TTS_URL, {
    method: 'POST',
    headers: { 'X-Goog-Api-Key': env.GOOGLE_TTS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { text: texto }, voice: { languageCode: idiomaDeVoz(nombre), name: nombre }, audioConfig: { audioEncoding: 'MP3' } })
  });
  if (!response.ok) throw new Error(`Google Text-to-Speech respondió HTTP ${response.status}.`);
  const body = await response.json();
  if (!body || !body.audioContent) throw new Error('Google Text-to-Speech no devolvió audio.');
  const out = path.join(dir, 'voz_google.mp3');
  fs.writeFileSync(out, Buffer.from(body.audioContent, 'base64'));
  const durationS = (await probe(out)) || estimateSpeechSeconds(texto);
  return { path: out, durationS, voz: 'google', nombre };
}

/** Prepara la voz según la opción y devuelve { path, durationS, voz }. */
async function prepareVoice({ voz = 'simulada', texto, audio, dir }, deps) {
  const d = { fs: nodeFs, env: process.env, fetchImpl: globalThis.fetch, ...deps };
  if (!VOCES.includes(voz)) throw new Error(`Voz desconocida: ${voz}. Opciones: ${VOCES.join(', ')}.`);
  if (voz !== 'grabada' && !String(texto || '').trim()) throw new Error('Falta el texto que dice la voz.');
  if (voz === 'grabada') return vozGrabada({ audio }, d);
  if (voz === 'clonada') return vozClonada({ texto, dir }, d);
  if (voz === 'google') return vozGoogle({ texto, dir }, d);
  return vozSimulada({ texto, dir }, d);
}

module.exports = { prepareVoice, razonClonadaApagada, razonGoogleApagada, vozRealPermitida, idiomaDeVoz, vozDeLaFicha, vozGoogle, VOCES, GOOGLE_VOZ_DEFECTO };
