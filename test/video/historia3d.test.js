'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const h = require('../../services/video/historia3d');
const { main } = require('../../scripts/planLion3d');

const GUION = path.join(__dirname, '..', '..', 'tools', 'lion3d', 'historia', 'guion-silla-vacia.json');
const guion = () => JSON.parse(fs.readFileSync(GUION, 'utf8'));

test('regla de los 3 segundos: ninguna toma del guion real se queda quieta', () => {
  const plan = h.planHistoria(guion());
  assert.ok(plan.tomas.length >= 10);
  for (const t of plan.tomas) assert.ok(t.cuadros / plan.fps <= h.TOMA_MAX, `${t.id} dura ${t.cuadros / plan.fps}`);
  assert.ok(plan.duracion < 32, `dura ${plan.duracion}`);
  assert.ok(plan.tomas.find((t) => t.id === 'tres-mensajes').desde < 7, 'la solución empieza antes del segundo 7');
});

test('las tomas van pegadas, sin huecos, y cada frase cabe en la suya', () => {
  const plan = h.planHistoria(guion());
  let cuadro = 1;
  for (const t of plan.tomas) {
    assert.equal(t.cuadroIni, cuadro); cuadro += t.cuadros;
    assert.ok(t.inicio >= t.desde && t.fin <= t.hasta, t.id);
    assert.ok(Math.abs(t.palabras.at(-1).fin - t.fin) < 0.01);
  }
  assert.equal(plan.cuadros, cuadro - 1);
  assert.equal(plan.boca.length, plan.cuadros);
});

test('Lion solo mueve la boca en las tomas donde habla', () => {
  const plan = h.planHistoria({ tomas: [{ id: 'a', frase: 'Hola amiga' }, { id: 'b', frase: 'Hola amiga', habla: false }] });
  const [a, b] = plan.tomas;
  const max = (t) => Math.max(...plan.boca.slice(t.cuadroIni, t.cuadroIni + t.cuadros).map((x) => x.abre));
  assert.ok(max(a) > 0.5); assert.equal(max(b), 0);
});

test('palabras: las fuertes quedan marcadas y los símbolos también cuentan', () => {
  const p = h.palabras({ frase: 'bajó un 25 %', resalta: ['25'] }, 0, 2);
  assert.deepEqual(p.map((x) => x.texto), ['bajó', 'un', '25', '%']);
  assert.deepEqual(p.map((x) => x.fuerte), [false, false, true, false]);
  assert.equal(p[0].inicio, 0); assert.equal(p.at(-1).fin, 2);
  assert.equal(h.palabras({ voz: 'solo voz' }, 0, 1).length, 2);
});

test('validar: avisa guion vacío, id malo o repetido, toma muda o muy larga', () => {
  assert.throws(() => h.planHistoria(null), /al menos una toma/);
  assert.throws(() => h.planHistoria({ tomas: [] }), /al menos una toma/);
  assert.throws(() => h.planHistoria({ tomas: [{ id: 'Con Espacios', frase: 'x' }] }), /necesita un id/);
  assert.throws(() => h.planHistoria({ tomas: [{ id: 'a', frase: 'x' }, { id: 'a', frase: 'y' }] }), /dos tomas con el id a/);
  assert.throws(() => h.planHistoria({ tomas: [{ id: 'a' }] }), /no tiene frase/);
  assert.throws(() => h.planHistoria({ tomas: [{ id: 'a', frase: 'Esta frase es tan larga que nadie se queda mirando la misma escena hasta que termina' }] }), /pártela en dos/);
});

test('sin precio ni oferta, y el dato dice de dónde sale', () => {
  const textos = guion().tomas.map((t) => `${t.frase} ${t.voz || ''}`).join(' ');
  assert.ok(!/\$|precio|gratis|oferta|promo/i.test(textos));
  assert.match(textos, /clínicas/);
  assert.match(textos, /GUÍA/);
});

test('líneas de voz: una por toma, dentro de su tiempo y con el texto que se lee', () => {
  const plan = h.planHistoria(guion()); const l = h.lineasVozHistoria(plan);
  assert.equal(l.length, plan.tomas.length);
  l.forEach((x, i) => { assert.ok(x.fin > x.inicio); assert.ok(x.fin <= plan.tomas[i].hasta); assert.ok(!/[“”%]/.test(x.voz)); });
});

test('planLion3d acepta también un guion de tomas', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'historia-'));
  assert.equal(main([GUION, dir]), 0);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8')).tomas.length);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'lineas-voz.json'), 'utf8')).length);
});

// ---------------- historia mezclada: "¿Cuántos dejaste en visto?" (ADR-058) ----------------
const VISTO = path.join(__dirname, '..', '..', 'tools', 'lion3d', 'visto', 'guion.json');
const visto = () => JSON.parse(fs.readFileSync(VISTO, 'utf8'));

test('historia mezclada: el gancho y dos escenas en 3D, el resto en 2D y a ritmo de voz real', () => {
  const plan = h.planHistoria(visto());
  assert.deepEqual(plan.tomas.filter((t) => t.estilo === '3d').map((t) => t.id), ['enterrado', 'perdidos', 'citas']);
  assert.ok(plan.tomas.filter((t) => t.estilo === '2d').length >= 5);
  assert.ok(plan.duracion >= 20 && plan.duracion <= 27, `dura ${plan.duracion}`);
  const lenta = h.planHistoria({ ritmo: 2.9, tomas: [{ id: 'a', frase: 'Hola amiga' }] }).tomas[0];
  const normal = h.planHistoria({ tomas: [{ id: 'a', frase: 'Hola amiga' }] }).tomas[0];
  assert.ok(Math.abs((lenta.fin - lenta.inicio) / (normal.fin - normal.inicio) - 2) < 0.02, 'la mitad del ritmo dura el doble');
});

test('reglas del kit: gancho de máximo 4 palabras, sin precio, y solo la toma para leer pasa de 3,2 s', () => {
  const g = visto(); const plan = h.planHistoria(g);
  assert.ok(plan.tomas[0].titular); assert.ok(plan.tomas[0].palabras.length <= 4);
  for (const t of plan.tomas) assert.ok(t.cuadros / plan.fps <= (t.id === 'cierre' ? h.TOMA_LEER : h.TOMA_MAX), t.id);
  const textos = g.tomas.map((t) => `${t.frase} ${t.voz || ''}`).join(' ');
  assert.ok(!/\$|precio|gratis|oferta|promo|%/i.test(textos)); assert.match(textos, /Comenta GUÍA y te mando los 3 mensajes/);
  const larga = 'Esta frase es larga y no cabe en una toma normal';
  assert.throws(() => h.planHistoria({ tomas: [{ id: 'a', frase: larga }] }), /máximo es 3.2/);
  assert.doesNotThrow(() => h.planHistoria({ tomas: [{ id: 'a', frase: larga, leer: true }] }));
});
