// El script del analista de mensajes: imprime, guarda el patrón y manda a Jarvis solo con --telegram. IA simulada.
const test = require('node:test');
const assert = require('node:assert/strict');
const { main } = require('../scripts/analistaMensajes');

const client = {
  listProspects: async () => ({ success: true, data: [{ id: '1', businessName: 'Salón Uno', businessType: 'spa' }] }),
  listMessages: async () => ({ success: true, data: [
    { direction: 'OUTBOUND', body: '¿Quién les contesta?', sentAt: '2026-12-20T15:00:00Z' },
    { direction: 'INBOUND', body: 'Yo', sentAt: '2026-12-20T15:10:00Z' }
  ] })
};

test('con --telegram manda el informe y guarda el patrón', async () => {
  const enviados = [];
  let guardado = null;
  const r = await main(['--telegram', '--desde', '2026-12-01'], {
    client, juez: async () => '{"respondio":"persona"}', writer: null,
    guardar: (a) => { guardado = a; }, notify: async (t) => { enviados.push(t); }
  });
  assert.equal(r.code, 0);
  assert.equal(enviados.length, 1);
  assert.match(enviados[0], /Respondió una persona en 1 \(100 %\)/);
  assert.equal(guardado.total.respondieron, 1);
});

test('sin --telegram no manda nada; si guardar falla, el informe sale igual', async () => {
  const enviados = [];
  const r = await main([], { client, juez: null, writer: null, guardar: () => { throw new Error('disco'); }, notify: async (t) => enviados.push(t) });
  assert.equal(r.code, 0);
  assert.equal(enviados.length, 0);
});

test('si el CRM falla, termina con error', async () => {
  const r = await main([], { client: { listProspects: async () => ({ success: false, error: 'caído' }) }, juez: null, writer: null });
  assert.equal(r.code, 1);
});
