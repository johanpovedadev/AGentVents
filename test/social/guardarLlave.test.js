const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { guardar } = require('../../scripts/guardarLlave');

test('guardar llave: reemplaza la línea vacía, no la muestra y rechaza lo que no es una llave', () => {
  const envPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'llave-')), '.env');
  const llave = `AIza${'x'.repeat(35)}`;
  assert.equal(guardar('YOUTUBE_API_KEY', llave, { envPath }).ok, true, 'crea el .env si no está');
  fs.writeFileSync(envPath, 'A=1\nYOUTUBE_API_KEY=\nB=2\n');
  const r = guardar('YOUTUBE_API_KEY', `\uFEFF${llave}\r\n`, { envPath });
  assert.equal(r.ok, true);
  assert.doesNotMatch(r.texto, /AIza/);
  assert.equal(fs.readFileSync(envPath, 'utf8'), `A=1\nYOUTUBE_API_KEY=${llave}\nB=2\n`);
  assert.equal(guardar('YOUTUBE_API_KEY', 'hola', { envPath }).ok, false);
  assert.equal(guardar('YOUTUBE_API_KEY', undefined, { envPath }).ok, false);
  assert.match(guardar('LION_PASSWORD', llave, { envPath }).texto, /No guardo/);
  assert.equal(fs.readFileSync(envPath, 'utf8').includes(llave), true, 'lo rechazado no toca el .env');
});
