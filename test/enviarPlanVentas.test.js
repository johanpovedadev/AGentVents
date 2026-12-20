// La tarea programada de envío: apagada por defecto y con modo de solo revisar (no manda nada).
const test = require('node:test');
const assert = require('node:assert/strict');
const { main } = require('../scripts/enviarPlanVentas');

test('apagada por defecto: sin VENTAS_ENVIO=1 no manda nada', async () => {
  const logs = [];
  const orig = console.log;
  console.log = (m) => logs.push(String(m));
  try {
    assert.equal(await main([], {}), 0);
    assert.match(logs.join('\n'), /apagado/);
    assert.equal(await main(['--revisar'], {}), 0, 'revisar nunca manda');
  } finally {
    console.log = orig;
  }
});
