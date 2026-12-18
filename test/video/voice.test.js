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
