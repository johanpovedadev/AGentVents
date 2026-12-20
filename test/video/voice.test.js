const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareVoice, razonClonadaApagada } = require('../../services/video/voice');
const { transcribeToSrt, whisperEnabled } = require('../../services/video/whisper');

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'voz-'));
}

test('voz simulada: silencio del largo del texto, sin gastar nada', async () => {
  let args;
  const dir = tmp();
  const v = await prepareVoice({ texto: 'uno dos tres cuatro cinco', dir }, { run: async (a) => { args = a; } });
  assert.equal(v.voz, 'simulada');
  assert.equal(v.durationS, 5);
  assert.ok(args.includes('anullsrc=r=44100:cl=mono'));
  assert.equal(args[args.length - 1], path.join(dir, 'voz_simulada.m4a'));
  await assert.rejects(prepareVoice({ texto: ' ', dir }, {}), /Falta el texto/);
  await assert.rejects(prepareVoice({ voz: 'robot', texto: 'x', dir }, {}), /Voz desconocida/);
});

test('voz grabada: usa el audio y su duración real', async () => {
  const dir = tmp();
  const audio = path.join(dir, 'nota.m4a');
  fs.writeFileSync(audio, 'x');
  const v = await prepareVoice({ voz: 'grabada', audio, dir }, { probe: async () => 33.2 });
  assert.deepEqual(v, { path: audio, durationS: 33.2, voz: 'grabada' });
  await assert.rejects(prepareVoice({ voz: 'grabada', dir }, {}), /falta --audio/);
  await assert.rejects(prepareVoice({ voz: 'grabada', audio, dir }, { probe: async () => null }), /No pude leer la duración/);
});

test('voz clonada: apagada sin ALLOW_REAL_AI ni llaves; con todo, llama a ElevenLabs', async () => {
  assert.match(razonClonadaApagada({}), /gasta plata/);
  assert.match(razonClonadaApagada({ ALLOW_REAL_AI: '1' }), /ELEVENLABS_API_KEY/);
  const dir = tmp();
  await assert.rejects(prepareVoice({ voz: 'clonada', texto: 'hola', dir }, { env: {} }), /gasta plata/);
  const env = { ALLOW_REAL_AI: '1', ELEVENLABS_API_KEY: 'k', ELEVENLABS_VOICE_ID: 'voz1' };
  let llamada;
  const fetchImpl = async (url, init) => { llamada = { url, init }; return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2]).buffer }; };
  const v = await prepareVoice({ voz: 'clonada', texto: 'hola', dir }, { env, fetchImpl, probe: async () => null });
  assert.match(llamada.url, /text-to-speech\/voz1$/);
  assert.equal(llamada.init.headers['xi-api-key'], 'k');
  assert.equal(JSON.parse(llamada.init.body).model_id, 'eleven_multilingual_v2');
  assert.equal(fs.readFileSync(v.path).length, 2);
  assert.equal(v.durationS, 5, 'si no se puede medir, se estima');
  const falla = async () => ({ ok: false, status: 401 });
  await assert.rejects(prepareVoice({ voz: 'clonada', texto: 'hola', dir }, { env, fetchImpl: falla }), /HTTP 401/);
});

test('whisper: solo corre si WHISPER_CMD está configurado', async () => {
  const dir = tmp();
  assert.equal(whisperEnabled({}), false);
  assert.equal(await transcribeToSrt('a.m4a', dir, { env: {} }), null);
  let llamada;
  const run = async (args, opts) => { llamada = { args, opts }; fs.writeFileSync(path.join(dir, 'nota.srt'), '1'); };
  const srt = await transcribeToSrt('/x/nota.m4a', dir, { env: { WHISPER_CMD: 'whisper' }, run });
  assert.equal(srt, path.join(dir, 'nota.srt'));
  assert.equal(llamada.opts.bin, 'whisper');
  assert.ok(llamada.args.includes('--output_format'));
  await assert.rejects(transcribeToSrt('/x/otra.m4a', dir, { env: { WHISPER_CMD: 'whisper', WHISPER_MODEL: 'base' }, run: async () => {} }), /no dejó el archivo/);
});

test('voz google: apagada sin ALLOW_REAL_AI ni llave; con todo, llama a Text-to-Speech (simulado)', async () => {
  const { razonGoogleApagada, idiomaDeVoz, GOOGLE_VOZ_DEFECTO } = require('../../services/video/voice');
  assert.match(razonGoogleApagada({}), /ALLOW_REAL_AI=1/);
  assert.match(razonGoogleApagada({ ALLOW_REAL_AI: '1' }), /GOOGLE_TTS_API_KEY/);
  assert.equal(idiomaDeVoz('es-ES-Neural2-B'), 'es-ES');
  assert.equal(idiomaDeVoz('raro'), 'es-US');
  assert.equal(idiomaDeVoz(undefined), 'es-US');
  const dir = tmp();
  await assert.rejects(prepareVoice({ voz: 'google', texto: 'hola', dir }, { env: {} }), /ALLOW_REAL_AI=1/);
  const env = { ALLOW_REAL_AI: '1', GOOGLE_TTS_API_KEY: 'g' };
  let llamada;
  const fetchImpl = async (url, init) => { llamada = { url, init }; return { ok: true, json: async () => ({ audioContent: Buffer.from([7, 8, 9]).toString('base64') }) }; };
  const v = await prepareVoice({ voz: 'google', texto: 'Soy el león', dir }, { env, fetchImpl, probe: async () => 3.2 });
  assert.equal(llamada.url, 'https://texttospeech.googleapis.com/v1/text:synthesize');
  assert.equal(llamada.init.headers['X-Goog-Api-Key'], 'g');
  assert.doesNotMatch(llamada.url, /key=/, 'la llave va en el encabezado, no en la dirección');
  const body = JSON.parse(llamada.init.body);
  assert.deepEqual(body.voice, { languageCode: 'es-US', name: GOOGLE_VOZ_DEFECTO });
  assert.equal(body.input.text, 'Soy el león');
  assert.deepEqual([...fs.readFileSync(v.path)], [7, 8, 9]);
  assert.equal(v.durationS, 3.2);
  assert.equal(v.voz, 'google');
  const otra = await prepareVoice({ voz: 'google', texto: 'hola', dir }, { env: { ...env, GOOGLE_TTS_VOZ: 'es-ES-Chirp3-HD-Puck' }, fetchImpl, probe: async () => null });
  assert.equal(JSON.parse(llamada.init.body).voice.languageCode, 'es-ES');
  assert.equal(otra.nombre, 'es-ES-Chirp3-HD-Puck');
  assert.equal(otra.durationS, 5);
  await assert.rejects(prepareVoice({ voz: 'google', texto: 'hola', dir }, { env, fetchImpl: async () => ({ ok: false, status: 403 }) }), /HTTP 403/);
  await assert.rejects(prepareVoice({ voz: 'google', texto: 'hola', dir }, { env, fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }), /no devolvió audio/);
});

test('vozDeLaFicha: Google usa la voz de la ficha de Lion si el .env no trae GOOGLE_TTS_VOZ', () => {
  const { vozDeLaFicha } = require('../../services/video/voice');
  assert.equal(vozDeLaFicha({ BRANDING_FICHA: '/no/existe.json' }), 'es-US-Chirp3-HD-Orus');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ficha-voz-'));
  const ruta = path.join(dir, 'f.json');
  fs.writeFileSync(ruta, JSON.stringify({ vozTTS: { nombre: 'es-US-Chirp3-HD-Sadaltager', alternativas: [], porQue: 'x' } }));
  assert.equal(vozDeLaFicha({ BRANDING_FICHA: ruta }), 'es-US-Chirp3-HD-Sadaltager');
  fs.writeFileSync(ruta, JSON.stringify({ vozTTS: null }));
  assert.equal(vozDeLaFicha({ BRANDING_FICHA: ruta }), null);
});

test('voz google: ALLOW_REAL_TTS=1 prende solo la voz (la oficina de Oracle), sin prender el resto de la IA', async () => {
  const { razonGoogleApagada, vozRealPermitida } = require('../../services/video/voice');
  assert.equal(vozRealPermitida({}), false);
  assert.equal(vozRealPermitida({ ALLOW_REAL_TTS: '1' }), true);
  assert.equal(vozRealPermitida({ ALLOW_REAL_AI: '1' }), true);
  assert.match(razonGoogleApagada({ ALLOW_REAL_TTS: '1' }), /GOOGLE_TTS_API_KEY/);
  assert.equal(razonGoogleApagada({ ALLOW_REAL_TTS: '1', GOOGLE_TTS_API_KEY: 'g' }), null);
});
