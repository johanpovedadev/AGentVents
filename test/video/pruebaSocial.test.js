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
