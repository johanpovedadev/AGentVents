// Guion del video de Lion en Remotion (ADR-031): solo datos, sin navegador.
const test = require('node:test');
const assert = require('node:assert');
const t = require('../remotion/src/tomas');

const PRUEBA_SOCIAL = new Set([96, 15]);

test('la versión corta dura entre 15 y 20 s y la larga 45 s', () => {
  assert.strictEqual(t.duracionEnFrames('corto') / t.FPS, 18);
  assert.strictEqual(t.duracionEnFrames('largo') / t.FPS, 45);
  assert.strictEqual(t.framesPorToma(), 90);
  assert.strictEqual(t.framesPorToma(60), 180);
});

test('las dos versiones abren con el gancho que le habla al dueño de negocio', () => {
  for (const tomas of Object.values(t.VERSIONES)) {
    assert.strictEqual(tomas[0].tipo, 'gancho');
    assert.match(tomas[0].texto, /^¿Tu negocio/);
    assert.strictEqual(tomas.at(-1).tipo, 'cta');
  }
});

test('solo usa las cifras ya aprobadas de la prueba social', () => {
  for (const tomas of Object.values(t.VERSIONES)) {
    for (const toma of tomas) if (toma.numero !== undefined) assert.ok(PRUEBA_SOCIAL.has(toma.numero));
  }
});

test('ninguna toma usa fotos: solo a Lion', () => {
  const texto = JSON.stringify(t.VERSIONES);
  assert.doesNotMatch(texto, /\.(jpe?g|png)/i);
});

test('tomaEnFrame dice qué toma se ve y cuánto lleva', () => {
  assert.deepStrictEqual(t.tomaEnFrame('corto', 0).indice, 0);
  const r = t.tomaEnFrame('corto', 95);
  assert.strictEqual(r.indice, 1);
  assert.strictEqual(r.frameLocal, 5);
  assert.strictEqual(t.tomaEnFrame('corto', 9999).indice, 5);
  assert.strictEqual(t.tomaEnFrame('corto', -3).indice, 0);
  assert.strictEqual(t.tomaEnFrame('largo', 30, 10).indice, 1);
});

test('una versión que no existe da un error claro', () => {
  assert.throws(() => t.duracionEnFrames('mediano'), /Versión desconocida/);
  assert.throws(() => t.tomaEnFrame('mediano', 0), /Versión desconocida/);
});
