const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const nube = require('../../services/video/nube');

const ok = {
  success: true,
  data: { guion: { titular: '¿Cuántas citas pierdes?', texto: 'secreto' }, video: { formato: 'personaje', archivo: '/x/fotos_privadas.mp4', voz: 'google', duracionS: 21 } }
};

test('enviarVideoATelegram: manda el archivo como video al chat de Jarvis', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nube-'));
  const archivo = path.join(dir, 'v.mp4');
  fs.writeFileSync(archivo, 'mp4');
  let llamada;
  const env = { HERMES_BOT_TOKEN: '123:abc', HERMES_CHAT_ID: '99' };
  const r = await nube.enviarVideoATelegram({ archivo, caption: 'x'.repeat(2000) }, { env, fetchImpl: async (url, init) => { llamada = { url, init }; return { ok: true, json: async () => ({ ok: true }) }; } });
  assert.deepEqual(r, { success: true });
  assert.equal(llamada.url, 'https://api.telegram.org/bot123:abc/sendVideo');
  assert.equal(llamada.init.body.get('chat_id'), '99');
  assert.equal(llamada.init.body.get('caption').length, nube.MAX_CAPTION);
  const video = llamada.init.body.get('video');
  assert.equal(video.name, 'v.mp4');
  assert.equal(await video.text(), 'mp4');

  assert.match((await nube.enviarVideoATelegram({ archivo }, { env: {} })).error, /HERMES_BOT_TOKEN/);
  const mala = await nube.enviarVideoATelegram({ archivo }, { env, fetchImpl: async () => ({ ok: false, status: 413, json: async () => ({ description: 'Request Entity Too Large' }) }) });
  assert.match(mala.error, /413: Request Entity Too Large/);
  const sinJson = await nube.enviarVideoATelegram({ archivo }, { env, fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) });
  assert.match(sinJson.error, /no recibió el video/);
  const caida = await nube.enviarVideoATelegram({ archivo }, { env, fetchImpl: async () => { throw new Error('sin red'); } });
  assert.match(caida.error, /sin red/);
});

test('pieDelVideo y lineaDeEstado: el registro público no lleva archivos, guion ni token', () => {
  assert.match(nube.pieDelVideo(ok), /^🎬 Video del día con Lion: ¿Cuántas citas pierdes\?\nSi te gusta, súbelo primero como borrador/);
  assert.match(nube.pieDelVideo({ success: true, data: { ...ok.data, video: { ...ok.data.video, formato: 'otro' } } }), /^🎬 Video del día: /);
  const linea = nube.lineaDeEstado(ok, { success: true });
  assert.equal(linea, 'Video del día listo: 21 s, formato personaje, voz google, enviado a Telegram.');
  assert.doesNotMatch(linea, /fotos_privadas|secreto|citas/);
  const sinVoz = nube.lineaDeEstado({ success: true, data: { ...ok.data, video: { ...ok.data.video, voz: 'simulada' } } }, { success: false, error: 'falló bot123:abc/sendVideo' });
  assert.match(sinVoz, /sin voz, no se pudo enviar a Telegram \(falló bot\*\*\*\/sendVideo\)/);
  assert.match(nube.lineaDeEstado(ok, null), /sin intento/);
  assert.equal(nube.lineaDeEstado({ success: false, error: 'carpeta privada' }), 'Video del día: no se pudo armar (detalle enviado a Telegram).');
});
