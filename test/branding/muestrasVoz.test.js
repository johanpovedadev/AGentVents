const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const m = require('../../services/branding/muestrasVoz');
const { FICHA_BASE } = require('../../services/branding/ficha');

test('vocesDeMuestra: la de la ficha primero y luego las alternativas; sin vozTTS, la de siempre', () => {
  assert.deepEqual(m.vocesDeMuestra(FICHA_BASE), ['es-US-Chirp3-HD-Orus', 'es-US-Chirp3-HD-Sadaltager', 'es-US-Chirp3-HD-Alnilam', 'es-US-Chirp3-HD-Charon']);
  assert.deepEqual(m.vocesDeMuestra({ ...FICHA_BASE, vozTTS: undefined }), ['es-US-Chirp3-HD-Orus']);
  assert.match(m.TEXTO, /CITAS/);
  assert.doesNotMatch(m.TEXTO, /\d/);
});

test('generarMuestras: sin permiso o sin llave no llama a nadie (falla cerrado)', async () => {
  let llamadas = 0;
  const sintetizar = async () => { llamadas++; };
  const sinPermiso = await m.generarMuestras({ env: { GOOGLE_TTS_API_KEY: 'k' } }, { sintetizar });
  assert.equal(sinPermiso.success, false);
  assert.match(sinPermiso.error, /ALLOW_REAL_AI=1/);
  const sinLlave = await m.generarMuestras({ env: { ALLOW_REAL_AI: '1' } }, { sintetizar });
  assert.match(sinLlave.error, /GOOGLE_TTS_API_KEY/);
  assert.equal(llamadas, 0);
  assert.match(m.formatMuestras(sinLlave), /No hice las muestras/);
});

test('generarMuestras (Google simulado): un mp3 por voz, con el mismo texto; si una falla, sigue con las demás', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'muestras-'));
  const pedidos = [];
  const fetchImpl = async (url, req) => {
    const body = JSON.parse(req.body); pedidos.push(body);
    if (body.voice.name.endsWith('Alnilam')) return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ audioContent: Buffer.from('mp3').toString('base64') }) };
  };
  const env = { ALLOW_REAL_AI: '1', GOOGLE_TTS_API_KEY: 'k', BRANDING_FICHA: path.join(dir, 'no.json') };
  const r = await m.generarMuestras({ env, dir }, { fetchImpl });
  assert.equal(r.success, true);
  assert.equal(r.data.recomendada, 'es-US-Chirp3-HD-Orus');
  assert.equal(pedidos.length, 4);
  assert.ok(pedidos.every((p) => p.input.text === m.TEXTO));
  assert.ok(fs.existsSync(path.join(dir, 'es-US-Chirp3-HD-Orus.mp3')));
  const fallida = r.data.archivos.find((a) => a.voz.endsWith('Alnilam'));
  assert.match(fallida.error, /HTTP 500/);
  const msg = m.formatMuestras(r);
  assert.match(msg, /Orus \(la de la ficha\)/);
  assert.match(msg, /Alnilam: no salió/);

  const todas = await m.generarMuestras({ env, dir }, { fetchImpl: async () => ({ ok: false, status: 403 }) });
  assert.equal(todas.success, false);
  assert.match(m.formatMuestras(todas), /no salió/);
});
