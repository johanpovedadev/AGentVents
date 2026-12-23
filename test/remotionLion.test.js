// Emociones de Lion, estilos y plantillas de prompt para Remotion (ADR-033): solo datos y cuentas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const em = require('../remotion/src/lion/emociones');
const es = require('../remotion/src/estilos');

const CARPETA_LION = path.join(__dirname, '..', 'remotion', 'public', 'lion');

test('cada emoción tiene su cara y su pose dibujadas', () => {
  for (const [nombre, e] of Object.entries(em.EMOCIONES)) {
    assert.ok(fs.existsSync(path.join(CARPETA_LION, `cabeza-${e.cara}.png`)), `falta la cara de ${nombre}`);
    assert.ok(fs.existsSync(path.join(CARPETA_LION, `cuerpo-${e.pose}.png`)), `falta la pose de ${nombre}`);
    assert.doesNotThrow(() => em.movimiento(e.movimiento, 10));
  }
  assert.ok(fs.existsSync(path.join(CARPETA_LION, 'cabeza-parpadeo.png')));
  assert.ok(Object.keys(em.EMOCIONES).length >= 10);
});

test('emocion() avisa si la emoción no existe', () => {
  assert.strictEqual(em.emocion('feliz').cara, 'feliz');
  assert.throws(() => em.emocion('furioso'), /Emoción desconocida/);
  assert.throws(() => em.movimiento('volar', 0), /Movimiento desconocido/);
});

test('rebote arranca en 0, se pasa de 1 y se asienta', () => {
  assert.strictEqual(em.rebote(0), 0);
  assert.strictEqual(em.rebote(-3), 0);
  const valores = Array.from({ length: 60 }, (_, i) => em.rebote(i + 1));
  assert.ok(Math.max(...valores) > 1, 'tiene sobrepaso');
  assert.ok(Math.abs(valores.at(-1) - 1) < 0.01, 'se asienta en 1');
});

test('cada frame depende solo del tiempo: mismo frame, mismo resultado', () => {
  const claves = [[0, 'cansado'], [1.5, 'sorprendido']];
  assert.deepStrictEqual(em.emocionEnFrame(claves, 37), em.emocionEnFrame(claves, 37));
});

test('antes de cambiar se encoge y cierra los ojos (anticipación), y al llegar rebota (toma)', () => {
  const claves = [[0, 'pensando'], [1, 'idea']];
  const antes = em.emocionEnFrame(claves, 28);
  assert.ok(antes.anticipacion > 0.5);
  assert.strictEqual(antes.cara, 'parpadeo');
  assert.strictEqual(antes.nombre, 'pensando');
  const lejos = em.emocionEnFrame(claves, 10);
  assert.strictEqual(lejos.anticipacion, 0);
  const llega = em.emocionEnFrame(claves, 30);
  assert.strictEqual(llega.nombre, 'idea');
  assert.strictEqual(llega.toma, 0);
  assert.strictEqual(llega.emoteK, 0);
  const despues = em.emocionEnFrame(claves, 32);
  assert.ok(despues.toma > 0);
  assert.ok(despues.emoteK > 0);
  assert.strictEqual(despues.emote, 'bombillo');
  assert.strictEqual(em.emocionEnFrame(claves, 400).anticipacion, 0);
});

test('parpadea solo con los ojos abiertos y a ratos', () => {
  const abiertos = [[0, 'neutral']];
  assert.strictEqual(em.emocionEnFrame(abiertos, 1).cara, 'parpadeo');
  assert.strictEqual(em.emocionEnFrame(abiertos, 10).cara, 'neutral');
  assert.strictEqual(em.emocionEnFrame([[0, 'feliz']], 1).cara, 'feliz');
});

test('hablando abre y cierra la boca', () => {
  const caras = new Set([10, 15, 20, 25].map((f) => em.emocionEnFrame([[0, 'hablando']], f).cara));
  assert.ok(caras.has('hablando') && caras.has('neutral'));
});

test('una clave puede cambiar la pose y el adorno', () => {
  const r = em.emocionEnFrame([[0, 'preocupado', { pose: 'abajo', emote: null }]], 20);
  assert.strictEqual(r.pose, 'abajo');
  assert.strictEqual(r.emote, null);
  assert.throws(() => em.emocionEnFrame([], 0), /Faltan las claves/);
  assert.throws(() => em.emocionEnFrame(null, 0), /Faltan las claves/);
});

test('la cabeza va detrás del cuerpo', () => {
  const r = em.emocionEnFrame([[0, 'pensando']], 40);
  assert.notDeepStrictEqual(r.movimiento, r.movimientoCabeza);
});

test('estilos: cada uno tiene fondos y colores, y cada etapa del embudo tiene el suyo', () => {
  for (const [nombre, e] of Object.entries(es.ESTILOS)) {
    assert.ok(e.fondos.length > 0, nombre);
    assert.match(e.texto, /^#/);
    assert.ok(['destello', 'barrido', 'corte'].includes(e.transicion));
  }
  assert.strictEqual(es.estiloParaEtapa('MOFU'), es.ESTILOS.noche);
  assert.strictEqual(es.estiloParaEtapa('otra'), es.ESTILOS.vivo);
  assert.throws(() => es.estilo('neon'), /Estilo desconocido/);
});

test('la plantilla del guion pide tomas de 3 s, emociones de Lion y la lista de prohibidos', () => {
  const p = es.promptGuionPorTomas({ tema: 'citas a las 9 p. m.', segundos: 18, etapa: 'MOFU', emociones: Object.keys(em.EMOCIONES) });
  assert.match(p, /6 tomas de 3 segundos \(18 s/);
  assert.match(p, /Estilo visual: noche/);
  assert.match(p, /cansado/);
  assert.match(p, /Prohibido: .*fotos de personas reales/);
  assert.match(p, /Comenta GUÍA/);
  const corto = es.promptGuionPorTomas({ tema: 'x', segundos: 1, emociones: ['feliz'] });
  assert.match(corto, /1 tomas de 3 segundos/);
  assert.match(corto, /Etapa del embudo: TOFU/);
  assert.match(es.promptGuionPorTomas({ tema: 'x', etapa: 'ZZZ', emociones: ['feliz'] }), /Estilo visual: vivo/);
  assert.throws(() => es.promptGuionPorTomas({ emociones: [] }), /Falta el tema/);
});
