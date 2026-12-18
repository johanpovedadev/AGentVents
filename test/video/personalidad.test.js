const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cargarPersonalidad, BASE } = require('../../services/video/personalidad');

test('cargarPersonalidad: sin archivo usa la base de Johan (sin cifras)', () => {
  const p = cargarPersonalidad({ env: { VIDEO_PERSONALIDAD: path.join(os.tmpdir(), 'no-existe.md') } });
  assert.equal(p.fuente, 'base');
  assert.equal(p.texto, BASE);
  assert.match(BASE, /León de Lion/);
  assert.doesNotMatch(BASE, /\d/);
});

test('cargarPersonalidad: un archivo de texto la reemplaza (recortado); vacío vuelve a la base', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pers-'));
  const ruta = path.join(dir, 'p.md');
  fs.writeFileSync(ruta, `  Soy Johan y hablo así. ${'x'.repeat(2000)}`);
  const p = cargarPersonalidad({ env: { VIDEO_PERSONALIDAD: ruta } });
  assert.equal(p.fuente, ruta);
  assert.equal(p.texto.length, 1500);
  assert.match(p.texto, /^Soy Johan/);
  fs.writeFileSync(ruta, '   ');
  assert.equal(cargarPersonalidad({ env: { VIDEO_PERSONALIDAD: ruta } }).fuente, 'base');
  assert.equal(cargarPersonalidad({ env: {}, fs: { readFileSync: () => { throw new Error('no'); } } }).fuente, 'base');
});
