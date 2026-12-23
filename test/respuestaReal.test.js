// ¿Respondió una persona o solo el saludo automático? Siempre con IA simulada (nunca la real).
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../services/respuestaReal');

const OUT = { direction: 'OUTBOUND', body: '¿Quién les contesta el WhatsApp?', sentAt: '2026-12-21T14:44:00Z' };
const IN = (body, sentAt = '2026-12-21T14:45:00Z') => ({ direction: 'INBOUND', body, sentAt });

test('sin nada escrito por el negocio: no respondió, sin gastar IA', async () => {
  let llamadas = 0;
  const juez = async () => { llamadas++; return '{}'; };
  assert.deepEqual(await R.respondioDeVerdad([OUT], { juez }), { real: false, motivo: 'no ha escrito nada', porIa: false });
  assert.equal((await R.respondioDeVerdad([OUT, IN('   ')], { juez })).real, false);
  assert.equal((await R.respondioDeVerdad(null, { juez })).real, false);
  assert.equal(llamadas, 0);
});

test('la IA decide: persona o automático, con su motivo', async () => {
  const persona = await R.respondioDeVerdad([OUT, IN('Yo, pero no alcanzo')], { juez: async () => '{"respondio":"persona","motivo":"contestó la pregunta"}' });
  assert.deepEqual(persona, { real: true, motivo: 'contestó la pregunta', porIa: true });
  const auto = await R.respondioDeVerdad([OUT, IN('Gracias por comunicarte con Taavá Studio.')], { juez: async () => 'Claro: ```{"respondio": "AUTOMATICO"}```' });
  assert.deepEqual(auto, { real: false, motivo: 'solo llegó un mensaje automático', porIa: true });
  const sinMotivo = await R.respondioDeVerdad([OUT, IN('sí')], { juez: async () => '{"respondio":"persona"}' });
  assert.equal(sinMotivo.motivo, 'respondió una persona');
});

test('sin IA, con IA que falla o que contesta otra cosa: no se sabe (null), nunca "respondió"', async () => {
  const conv = [OUT, IN('Hola')];
  assert.equal((await R.respondioDeVerdad(conv)).real, null);
  assert.equal((await R.respondioDeVerdad(conv, { juez: async () => { throw new Error('cuota'); } })).real, null);
  assert.equal((await R.respondioDeVerdad(conv, { juez: async () => 'no tengo idea' })).real, null);
  assert.equal((await R.respondioDeVerdad(conv, { juez: async () => '{"respondio":"quizas"}' })).real, null);
  assert.equal((await R.respondioDeVerdad(conv, { juez: async () => '{roto}' })).real, null);
});

test('la conversación va en orden, con quién habló y cuándo, y sin mensajes vacíos', () => {
  const texto = R.conversacionParaIa([IN('respuesta', '2026-12-21T14:45:00Z'), OUT, { direction: 'NOTA', body: 'x' }, IN('', 'x'), { direction: 'INBOUND', body: 'sin hora', sentAt: 'mal' }]);
  const lineas = texto.split('\n');
  assert.equal(lineas.length, 3);
  assert.match(lineas[0], /sin hora\] NEGOCIO: sin hora/);
  assert.match(lineas[1], /^\[2026-12-21 14:44 UTC\] JOHAN: /);
  assert.match(lineas[2], /NEGOCIO: respuesta$/);
  assert.match(R.promptJuez(texto), /"persona" o "automatico"/);
});

test('leerJson y juez de Gemini sin clave', () => {
  assert.deepEqual(R.leerJson('x {"a":1} y'), { a: 1 });
  assert.equal(R.leerJson('nada'), null);
  assert.equal(R.leerJson(undefined), null);
  assert.equal(R.juezGemini({}), undefined);
});
