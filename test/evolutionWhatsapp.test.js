// Cliente de Evolution para el 313: con un fetch falso (no hay red ni WhatsApp real).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEvolutionWhatsapp, evolutionConfig } = require('../services/evolutionWhatsapp');

function fetchFalso(respuestas) {
  const llamadas = [];
  const f = async (url, opts) => {
    llamadas.push({ url, opts });
    const r = respuestas.shift();
    return { ok: r.status < 400, status: r.status, text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
  };
  f.llamadas = llamadas;
  return f;
}

const CFG = { url: 'http://127.0.0.1:8090/', apikey: 'k', instance: 'johan313' };

test('config por defecto y falta de clave', () => {
  assert.deepEqual(evolutionConfig({ EVOLUTION_APIKEY: ' a ', EVOLUTION_INSTANCE: 'johan313' }),
    { url: 'http://127.0.0.1:8090', apikey: 'a', instance: 'johan313' });
  assert.throws(() => createEvolutionWhatsapp({ url: 'x', apikey: '', instance: '' }), /faltan/);
});

test('conectado, tiene WhatsApp y manda texto con la clave en el encabezado', async () => {
  const f = fetchFalso([
    { status: 200, body: { instance: { state: 'open' } } },
    { status: 200, body: [{ exists: true, jid: '573001111111@s.whatsapp.net' }] },
    { status: 200, body: [{}] },
    { status: 201, body: { key: { id: 'abc' } } }
  ]);
  const wa = createEvolutionWhatsapp(CFG, { fetchImpl: f });
  assert.equal(await wa.isConnected(), true);
  assert.equal(await wa.hasWhatsapp('573001111111'), true);
  assert.equal(await wa.hasWhatsapp('573001111111'), null, 'si Evolution no dice, no se adivina');
  assert.deepEqual(await wa.sendText('573001111111', 'hola'), { key: { id: 'abc' } });
  assert.equal(f.llamadas[0].url, 'http://127.0.0.1:8090/instance/connectionState/johan313');
  assert.equal(f.llamadas[3].opts.headers.apikey, 'k');
  assert.deepEqual(JSON.parse(f.llamadas[3].opts.body), { number: '573001111111', text: 'hola' });
});

test('errores: estado HTTP, sin confirmación y texto que no es JSON', async () => {
  const wa = createEvolutionWhatsapp(CFG, { fetchImpl: fetchFalso([
    { status: 429, body: 'rate-overlimit' },
    { status: 200, body: {} },
    { status: 200, body: 'no json' }
  ]) });
  await assert.rejects(wa.sendText('1', 'x'), (e) => e.status === 429 && /rate-overlimit/.test(e.detalle));
  await assert.rejects(wa.sendText('1', 'x'), /sin confirmación|no devolvió confirmación/);
  assert.equal(await wa.isConnected(), false);
});

test('historial: cuántos mensajes hay con ese número en el 313 (Evolution findMessages)', async () => {
  const { createEvolutionWhatsapp } = require('../services/evolutionWhatsapp');
  const llamadas = [];
  const respuestas = [{ messages: { total: 3, records: [] } }, { messages: { records: [1, 2] } }, [1], { raro: true }];
  const fetchImpl = async (url, init) => {
    llamadas.push([url, JSON.parse(init.body)]);
    const d = respuestas.shift();
    return { ok: true, status: 200, text: async () => JSON.stringify(d) };
  };
  const wa = createEvolutionWhatsapp({ url: 'http://evo', apikey: 'k', instance: 'johan313' }, { fetchImpl });
  assert.equal(await wa.historial('+57 302 000 0000'), 3);
  assert.equal(llamadas[0][0], 'http://evo/chat/findMessages/johan313');
  assert.equal(llamadas[0][1].where.key.remoteJid, '573020000000@s.whatsapp.net');
  assert.equal(await wa.historial('573020000000'), 2);
  assert.equal(await wa.historial('573020000000'), 1);
  await assert.rejects(() => wa.historial('573020000000'), /no entendí el historial/);
});
