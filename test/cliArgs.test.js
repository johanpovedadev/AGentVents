const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, list } = require('../services/cliArgs');

test('parseArgs: valores, banderas y opciones repetidas', () => {
  const a = parseArgs(['suelto', '--tenant', '1', '--buscar', 'citas', '--buscar', 'pilates', '--telegram', '--sin-base']);
  assert.deepEqual(a, { tenant: '1', buscar: ['citas', 'pilates'], telegram: true, 'sin-base': true });
  assert.deepEqual(list(a.buscar), ['citas', 'pilates']);
  assert.deepEqual(list('a, b,,c'), ['a', 'b', 'c']);
  assert.deepEqual(list(undefined), []);
  assert.deepEqual(list(true), []);
});
