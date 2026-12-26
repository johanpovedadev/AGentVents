'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const lion3d = require('../../services/video/lion3d');
const { main } = require('../../scripts/planLion3d');

const GUION = path.join(__dirname, '..', '..', 'tools', 'lion3d', 'guion-mensaje-ausencia.json');

test('silabas: cuenta núcleos vocálicos del español', () => {
  assert.equal(lion3d.silabas('Hola').length, 2);
  assert.equal(lion3d.silabas('Leo').length, 2, 'hiato: dos vocales fuertes son dos sílabas');
  assert.equal(lion3d.silabas('bueno').length, 2, 'diptongo: ue es una sola');
  assert.equal(lion3d.silabas('que guiso').length, 3, 'la u de que/gui no suena');
  assert.equal(lion3d.silabas('pan y queso').length, 4, 'la y sola es una sílaba');
  assert.deepEqual(lion3d.silabas('¡Sígueme!'), ['í', 'e', 'e']);
  assert.deepEqual(lion3d.silabas('123 ...'), []);
  assert.deepEqual(lion3d.silabas(undefined), []);
});

test('duracionFrase: más sílabas, más tiempo, con un mínimo', () => {
  assert.ok(lion3d.duracionFrase('Así nadie se queda sin respuesta') > lion3d.duracionFrase('Hola'));
  assert.equal(lion3d.duracionFrase('ya'), 0.6);
});

test('validar: rechaza guiones vacíos, sin texto o con gestos y planos que no existen', () => {
  assert.throws(() => lion3d.planDesdeGuion({}), /al menos una frase/);
  assert.throws(() => lion3d.planDesdeGuion({ frases: [] }), /al menos una frase/);
  assert.throws(() => lion3d.planDesdeGuion({ frases: [{ texto: '  ' }] }), /no tiene texto/);
  assert.throws(() => lion3d.planDesdeGuion({ frases: [{ texto: 'Hola', gesto: 'bailar' }] }), /Gesto desconocido/);
  assert.throws(() => lion3d.planDesdeGuion({ frases: [{ texto: 'Hola', plano: 'dron' }] }), /Plano desconocido/);
});

test('plan del guion real: frases en orden, sin solaparse y dentro del video', () => {
  const plan = lion3d.planDesdeGuion(JSON.parse(fs.readFileSync(GUION, 'utf8')));
  assert.equal(plan.fps, 24);
  assert.equal(plan.cuadros, Math.ceil(plan.duracion * 24));
  assert.ok(plan.duracion > 10 && plan.duracion < 25, `dura ${plan.duracion} s`);
  for (let i = 1; i < plan.frases.length; i++) {
    assert.ok(plan.frases[i].inicio > plan.frases[i - 1].fin, 'una frase empieza después de la anterior');
  }
  assert.ok(plan.frases[0].fin < 1.6, 'el gancho dura menos de 1,6 s');
  assert.match(plan.frases.at(-1).subtitulo, /SÍGUEME/);
  assert.equal(plan.frases.filter((f) => f.tarjeta).length, 3, 'tres pasos con tarjeta');
  assert.ok(plan.frases.every((f) => !/\$|precio|gratis|oferta/i.test(f.texto)), 'sin precio ni oferta');
});

test('boca: un valor por cuadro, cerrada en las pausas y abierta mientras habla', () => {
  const plan = lion3d.planDesdeGuion({ frases: [{ texto: 'Hola amigo' }, { texto: 'uno dos' }] });
  assert.equal(plan.boca.length, plan.cuadros);
  assert.deepEqual(plan.boca.map((b) => b.cuadro), Array.from({ length: plan.cuadros }, (_, i) => i + 1));
  assert.ok(plan.boca.every((b) => b.abre >= 0 && b.abre <= 1));
  const [f1, f2] = plan.frases;
  const enPausa = plan.boca[Math.round(((f1.fin + f2.inicio) / 2) * 24)];
  assert.equal(enPausa.abre, 0, 'entre frases la boca está cerrada');
  assert.ok(plan.boca.slice(0, Math.round(f1.fin * 24)).some((b) => b.abre > 0.5), 'la a de hola abre bastante');
  assert.ok(plan.boca.some((b) => b.redondo === 1), 'la o y la u redondean');
  assert.equal(plan.boca.at(-1).abre, 0, 'al final se queda callado');
});

test('tiempos del guion mandan si vienen escritos', () => {
  const plan = lion3d.planDesdeGuion({ frases: [{ texto: 'Hola', inicio: 1, fin: 2 }, { texto: 'chao' }] });
  assert.equal(plan.frases[0].inicio, 1);
  assert.equal(plan.frases[0].fin, 2);
  assert.ok(plan.frases[1].inicio > 2);
});

test('parpadeos: repetibles con la misma semilla, distintos con otra, nunca pegados', () => {
  const g = { frases: [{ texto: 'una frase larga para que dure varios segundos y parpadee varias veces seguidas' }] };
  const a = lion3d.planDesdeGuion({ ...g, semilla: 3 }).parpadeos;
  const b = lion3d.planDesdeGuion({ ...g, semilla: 3 }).parpadeos;
  const c = lion3d.planDesdeGuion({ ...g, semilla: 99 }).parpadeos;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length >= 2);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] - a[i - 1] >= 2 * 24, 'al menos 2 s entre parpadeos');
});

test('pose: el vaivén mueve el saludo y las poses quietas no cambian', () => {
  const s0 = lion3d.pose('saludo', 0);
  const s1 = lion3d.pose('saludo', 0.1);
  assert.notDeepEqual(s0.codo, s1.codo);
  assert.deepEqual(lion3d.pose('senalar', 0), lion3d.pose('senalar', 3));
  const c = lion3d.pose('celebrar', 0.08);
  assert.notDeepEqual(c.hombro, lion3d.POSES.celebrar.hombro, 'celebrar mueve el hombro');
  for (const g of Object.values(lion3d.GESTOS)) {
    assert.ok(lion3d.POSES[g.a] && lion3d.POSES[g.b], 'cada gesto usa poses que existen');
  }
});

test('brazos: cada gesto llega a su pose y cambia suave desde el anterior', () => {
  const plan = lion3d.planDesdeGuion({ frases: [{ texto: 'Mira esto que te voy a mostrar', gesto: 'senalar' }, { texto: 'Sígueme ya mismo', gesto: 'saludo' }] });
  const enSenalar = plan.brazos.find((k) => (k.cuadro - 1) / 24 > plan.frases[0].inicio + 0.5);
  assert.deepEqual(enSenalar.b, lion3d.POSES.senalar, 'el brazo de la derecha señala la tarjeta');
  assert.deepEqual(enSenalar.a, lion3d.POSES.reposo);
  const cambio = plan.frases[1].inicio - 0.25;
  const medio = plan.brazos.find((k) => (k.cuadro - 1) / 24 > cambio + 0.12);
  const [desde, hasta] = [lion3d.POSES.senalar.hombro[1], lion3d.POSES.cintura.hombro[1]];
  assert.ok(medio.b.hombro[1] < desde && medio.b.hombro[1] > hasta, 'a mitad del cambio está entre las dos poses');
  assert.equal(plan.brazos[0].cuadro, 1);
});

test('cabeza, tronco y cámara: claves en orden y el salto solo al celebrar', () => {
  const plan = lion3d.planDesdeGuion({ frases: [{ texto: '¡Hola!', plano: 'cerca' }, { texto: 'ya ganamos todos', gesto: 'celebrar', plano: 'lado' }] });
  assert.equal(plan.cabeza[0].cuadro, 1);
  assert.ok(plan.cabeza.some((k) => k.cejas === 1), 'la frase con ¡! sube las cejas del todo');
  const zs = (desde, hasta) => plan.tronco.filter((k) => (k.cuadro - 1) / 24 >= desde && (k.cuadro - 1) / 24 <= hasta).map((k) => k.z);
  assert.ok(Math.max(...zs(plan.frases[1].inicio, plan.frases[1].fin)) > 0.03, 'salta al celebrar');
  assert.ok(Math.max(...zs(plan.frases[0].inicio, plan.frases[0].fin)) < 0.02, 'no salta al saludar');
  assert.deepEqual(plan.camara.map((c) => c.plano), ['cerca', 'lado']);
  assert.equal(plan.camara[0].cuadro, 1);
});

test('lineasVoz: mismo formato que los otros videos para ponerle la voz en el PC', () => {
  const plan = lion3d.planDesdeGuion({ frases: [{ texto: 'Hola', subtitulo: 'Hola, soy Lion' }] });
  assert.deepEqual(lion3d.lineasVoz(plan), [{ inicio: plan.frases[0].inicio, fin: plan.frases[0].fin, voz: 'Hola', subtitulo: ['HOLA, SOY LION'] }]);
});

test('script planLion3d: escribe plan.json y lineas-voz.json, y explica el uso si faltan datos', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lion3d-'));
  const log = console.log; const err = console.error;
  const dichos = [];
  console.log = (m) => dichos.push(m); console.error = (m) => dichos.push(m);
  try {
    assert.equal(main([]), 1);
    assert.equal(main([GUION, dir]), 0);
  } finally { console.log = log; console.error = err; }
  assert.match(dichos[0], /Uso/);
  assert.match(dichos[1], /Plan listo/);
  const plan = JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8'));
  const voz = JSON.parse(fs.readFileSync(path.join(dir, 'lineas-voz.json'), 'utf8'));
  assert.equal(voz.length, plan.frases.length);
  fs.rmSync(dir, { recursive: true, force: true });
});
