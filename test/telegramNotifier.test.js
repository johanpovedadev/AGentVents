const test = require('node:test');
const assert = require('node:assert/strict');
const notifier = require('../services/telegramNotifier');

test.beforeEach(() => {
  process.env.HERMES_BOT_TOKEN = '123:abc';
  process.env.HERMES_CHAT_ID = '5534032418';
});

test('postToTelegram envía el texto al chat configurado', async () => {
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://api.telegram.org/bot123:abc/sendMessage');
    assert.deepEqual(JSON.parse(options.body), { chat_id: '5534032418', text: 'hola' });
    return { ok: true, status: 200, json: async () => ({}) };
  };
  assert.deepEqual(await notifier.postToTelegram('hola'), { success: true });
});

test('postToTelegram maneja configuración, respuesta y red inválidas', async () => {
  delete process.env.HERMES_BOT_TOKEN;
  assert.match((await notifier.postToTelegram('hola')).error, /HERMES_BOT_TOKEN/);
  process.env.HERMES_BOT_TOKEN = '123:abc';
  global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ description: 'chat no encontrado' }) });
  assert.match((await notifier.postToTelegram('hola')).error, /chat no encontrado/);
  global.fetch = async () => { throw new Error('caído'); };
  assert.match((await notifier.postToTelegram('hola')).error, /caído/);
});

test('los mensajes largos (plan con 18 contactos) se parten en varios de menos de 4096', () => {
  const { splitMessage } = require('../services/telegramNotifier');
  const long = Array.from({ length: 30 }, (_, i) => `${i}. Negocio\n   💬 ${'x'.repeat(180)}`).join('\n\n');
  const parts = splitMessage(long);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 4000));
  assert.equal(parts.join('\n\n'), long, 'no se pierde nada');
  assert.deepEqual(splitMessage('corto'), ['corto']);
  assert.ok(splitMessage('y'.repeat(9000)).every((p) => p.length <= 4000));
});

test('sendVideo: manda el archivo al chat de Jarvis con su pie recortado; errores claros', async () => {
  const { sendVideo, MAX_CAPTION } = require('../services/telegramNotifier');
  const env = { HERMES_BOT_TOKEN: 'tok', HERMES_CHAT_ID: '42' };
  const fsFalso = { readFileSync: () => Buffer.from('video') };
  let pedido;
  const ok = await sendVideo({ archivo: '/srv/v.mp4', caption: 'x'.repeat(2000) }, { env, fs: fsFalso, fetchImpl: async (url, o) => { pedido = { url, o }; return { ok: true, json: async () => ({ ok: true }) }; } });
  assert.deepEqual(ok, { success: true });
  assert.equal(pedido.url, 'https://api.telegram.org/bottok/sendVideo');
  assert.equal(pedido.o.body.get('chat_id'), '42');
  assert.equal(pedido.o.body.get('caption').length, MAX_CAPTION);
  assert.equal(pedido.o.body.get('video').name, 'v.mp4');
  assert.match((await sendVideo({ archivo: 'a' }, { env: {} })).error, /HERMES_BOT_TOKEN/);
  const rechazo = await sendVideo({ archivo: 'a' }, { env, fs: fsFalso, fetchImpl: async () => ({ ok: false, status: 413, json: async () => ({ description: 'Request Entity Too Large' }) }) });
  assert.match(rechazo.error, /413: Request Entity Too Large/);
  const sinCuerpo = await sendVideo({ archivo: 'a' }, { env, fs: fsFalso, fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) });
  assert.match(sinCuerpo.error, /500: no recibió el video/);
  const caido = await sendVideo({ archivo: 'a' }, { env, fs: { readFileSync: () => { throw new Error('no existe'); } } });
  assert.match(caido.error, /No pude mandar el video a Telegram: no existe/);
  const porDefecto = await sendVideo({ archivo: 'a' }, { env, fs: fsFalso, fetchImpl: async (u, o) => { pedido = o; return { ok: true, json: async () => ({}) }; } });
  assert.equal(porDefecto.success, true);
  assert.equal(pedido.body.get('caption'), '');
});
