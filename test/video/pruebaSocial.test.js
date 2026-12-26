const test = require('node:test');
const assert = require('node:assert/strict');
const ps = require('../../services/video/pruebaSocial');

test('prueba social: los números del informe real, sin teléfonos ni nombre del estudio', () => {
  const caso = ps.casoPrincipal();
  assert.deepEqual(caso.ultimos7Dias, { mensajes: 96, chats: 15 });
  assert.deepEqual(caso.ayer, { mensajes: 41, chats: 10 });
  assert.deepEqual([...ps.numerosPermitidos()].sort(), ['10', '15', '41', '96']);
  const todo = JSON.stringify(ps.CASOS) + ps.frasePruebaSocial() + ps.datoParaPrompt();
  assert.doesNotMatch(todo, /\d{7,}/, 'ningún teléfono');
  assert.doesNotMatch(todo, /Bri/);
  assert.match(ps.frasePruebaSocial(), /^El agente que instalé en un estudio de pilates en Bogotá contestó 96 mensajes en 15 chats/);
});

test('pruebaEnCues: tarjeta cuando una frase dice un número real; nada si no lo dice', () => {
  const cues = [{ start: 0, end: 2, text: 'Si contestas tarde' }, { start: 2, end: 4, text: 'contestó 96 mensajes' }];
  const p = ps.pruebaEnCues(cues, 10);
  assert.deepEqual(p, {
    start: 2, end: 5.5, numero: '96', detalle: 'mensajes en 15 chats en una semana',
    fuente: ['Fuente: informe diario del agente, 18 dic 2026', 'Un estudio de pilates en Bogotá']
  });
  assert.equal(ps.pruebaEnCues([{ start: 1, end: 2, text: 'y 41 en un día' }], 3).end, 3, 'no se pasa del final');
  assert.equal(ps.pruebaEnCues([{ start: 1, end: 2, text: 'y 41 en un día' }], 3).detalle, 'mensajes en 10 chats en un solo día');
  assert.equal(ps.pruebaEnCues([{ start: 1, end: 2, text: 'y 41' }]).end, 4.5, 'sin duración, 3,5 s');
  assert.equal(ps.pruebaEnCues([{ start: 0, end: 1, text: '15 chats y 7 días' }], 5), null, 'solo los mensajes abren la tarjeta');
  assert.equal(ps.pruebaEnCues(null, 5), null);
  assert.equal(ps.pruebaEnCues([{ start: 0, end: 1 }], 5), null);
});
