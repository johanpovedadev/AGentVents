// Cliente del cartero de avisos (21 dic 2026). Sin red: fetch simulado. Sin Telegram real.
const test = require('node:test');
const assert = require('node:assert/strict');
const { entregar, agenteDe } = require('../services/cartero');
const telegram = require('../services/telegramNotifier');
const notifier = require('../services/notifier');

const fetchOk = (llamadas) => async (url, o) => { llamadas.push({ url, o, body: JSON.parse(o.body) }); return { ok: true, json: async () => ({ ok: true, resultado: 'en-cola' }) }; };

test('sin CARTERO_URL no pasa por el cartero (todo sigue como antes)', async () => {
  assert.deepEqual(await entregar('hola', { env: {} }), { via: 'no' });
  assert.deepEqual(await entregar('hola', { env: { CARTERO_URL: 'http://x' }, fetchImpl: null }), { via: 'no' });
});

test('con CARTERO_URL entrega a /aviso con agente, prioridad, clave y llave', async () => {
  const llamadas = [];
  const r = await entregar('Informe del lunes', { prioridad: 'urgente', clave: 'k1', env: { CARTERO_URL: 'http://127.0.0.1:8105/', CARTERO_TOKEN: 's', name: 'agentvents-analista' }, fetchImpl: fetchOk(llamadas) });
  assert.deepEqual(r, { via: 'cartero', resultado: 'en-cola' });
  assert.equal(llamadas[0].url, 'http://127.0.0.1:8105/aviso');
  assert.equal(llamadas[0].o.headers['X-Cartero'], 's');
  assert.deepEqual(llamadas[0].body, { agente: 'analista', prioridad: 'urgente', texto: 'Informe del lunes', clave: 'k1' });
  const sinClave = [];
  await entregar('x', { env: { CARTERO_URL: 'http://x' }, fetchImpl: fetchOk(sinClave) });
  assert.deepEqual(sinClave[0].body, { agente: 'agentvents', prioridad: 'resumen', texto: 'x' });
  assert.equal(sinClave[0].o.headers['X-Cartero'], undefined);
});

test('el cartero caído o que rechaza: va directo', async () => {
  assert.equal((await entregar('x', { env: { CARTERO_URL: 'http://x' }, fetchImpl: async () => { throw new Error('ECONNREFUSED'); } })).via, 'no');
  assert.equal((await entregar('x', { env: { CARTERO_URL: 'http://x' }, fetchImpl: async () => ({ ok: false, json: async () => ({ ok: false }) }) })).via, 'no');
  assert.equal((await entregar('x', { env: { CARTERO_URL: 'http://x' }, fetchImpl: async () => ({ ok: true, json: async () => { throw new Error('html'); } }) })).via, 'no');
});

test('el nombre del agente sale de PM2 o de CARTERO_AGENTE', () => {
  assert.equal(agenteDe({ name: 'agentvents-seguimientos' }), 'seguimientos');
  assert.equal(agenteDe({ CARTERO_AGENTE: 'grupos-313', name: 'agentvents-x' }), 'grupos-313');
  assert.equal(agenteDe({}), 'agentvents');
});

test('broadcast: si el cartero lo recibe, no va directo a Telegram; si no, sí', async () => {
  const directos = [];
  telegram.postToTelegram = async (m) => { directos.push(m); return { success: true }; };
  const recibido = await notifier.broadcast('hola', { cartero: { entregar: async () => ({ via: 'cartero', resultado: 'enviado' }) } });
  assert.equal(recibido.success, true);
  assert.equal(recibido.cartero.resultado, 'enviado');
  assert.equal(directos.length, 0);
  const directo = await notifier.broadcast('hola', { cartero: { entregar: async () => ({ via: 'no' }) } });
  assert.equal(directo.telegram.success, true);
  assert.deepEqual(directos, ['hola']);
});

test('urgente marca la prioridad', async () => {
  let opts = null;
  const original = notifier.broadcast;
  notifier.broadcast = async (m, o) => { opts = o; return { success: true }; };
  try {
    await notifier.urgente('alguien espera', { agente: 'inbox' });
  } finally {
    notifier.broadcast = original;
  }
  assert.deepEqual(opts, { agente: 'inbox', prioridad: 'urgente' });
});
