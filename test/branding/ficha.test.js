const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { FICHA_BASE, cargarFicha, validarFicha } = require('../../services/branding/ficha');

test('ficha base: Lion, viajero que vende, original, sin cifras y con cierre CITAS', () => {
  assert.equal(validarFicha({ ...FICHA_BASE }).nombre, 'Lion');
  assert.match(FICHA_BASE.cta, /CITAS/);
  assert.equal(FICHA_BASE.visual.carpeta, 'leon');
  assert.match(FICHA_BASE.apodo, /Ruta de Viaje Lion/);
  assert.equal(FICHA_BASE.visual.segundosPorToma, 3);
  assert.equal(FICHA_BASE.vozTTS.nombre, 'es-US-Chirp3-HD-Orus');
  assert.ok(FICHA_BASE.metodosVenta.every((m) => ['fuerte', 'practica'].includes(m.evidencia)));
  assert.doesNotMatch(JSON.stringify(FICHA_BASE.metodosVenta), /reptil/i);
  assert.doesNotMatch(FICHA_BASE.historia + FICHA_BASE.frases.join(' '), /\d/);
  assert.doesNotMatch(JSON.stringify(FICHA_BASE.frases), /simba|rey le[oó]n/i);
  assert.ok(Object.isFrozen(FICHA_BASE));
});

test('validarFicha: pide los campos y un cierre con CITAS; rechaza patrones dañados', () => {
  assert.throws(() => validarFicha({ ...FICHA_BASE, nombre: '' }), /falta "nombre"/);
  assert.throws(() => validarFicha({ ...FICHA_BASE, frases: [] }), /falta "frases"/);
  assert.throws(() => validarFicha({ ...FICHA_BASE, cta: 'Escríbeme' }), /CITAS/);
  assert.throws(() => validarFicha({ ...FICHA_BASE, nunca: [{ regla: 'x', patron: '(' }] }), SyntaxError);
});

test('cargarFicha: sin archivo usa la base; con archivo cambia solo lo que trae', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ficha-'));
  const sinArchivo = cargarFicha({ env: { BRANDING_FICHA: path.join(dir, 'no.json') } });
  assert.equal(sinArchivo.fuente, 'base');
  assert.equal(sinArchivo.aviso, null);

  const ruta = path.join(dir, 'f.json');
  fs.writeFileSync(ruta, JSON.stringify({ nombre: 'Pacho', visual: { carpeta: 'leon-casco' } }));
  const c = cargarFicha({ env: { BRANDING_FICHA: ruta } });
  assert.equal(c.fuente, ruta);
  assert.equal(c.ficha.nombre, 'Pacho');
  assert.equal(c.ficha.visual.carpeta, 'leon-casco');
  assert.equal(c.ficha.visual.descripcion, FICHA_BASE.visual.descripcion);
  assert.equal(c.ficha.firma, FICHA_BASE.firma);

  const porDefecto = cargarFicha({ env: {}, fs: { readFileSync: () => { const e = new Error('no'); e.code = 'ENOENT'; throw e; } } });
  assert.equal(porDefecto.fuente, 'base');
});

test('cargarFicha: un archivo dañado o inválido no tumba el video, avisa y usa la base', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ficha-'));
  const ruta = path.join(dir, 'f.json');
  fs.writeFileSync(ruta, '{ esto no es json');
  const danado = cargarFicha({ env: { BRANDING_FICHA: ruta } });
  assert.equal(danado.ficha, FICHA_BASE);
  assert.match(danado.aviso, /No pude leer/);

  fs.writeFileSync(ruta, JSON.stringify({ cta: 'Llámame' }));
  const invalido = cargarFicha({ env: { BRANDING_FICHA: ruta } });
  assert.equal(invalido.ficha, FICHA_BASE);
  assert.match(invalido.aviso, /no sirve .*CITAS/);

  fs.writeFileSync(ruta, 'null');
  assert.equal(cargarFicha({ env: { BRANDING_FICHA: ruta } }).ficha.nombre, 'Lion');
});
