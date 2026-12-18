const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../../services/video/plan');

test('estimateSpeechSeconds: ~2,5 palabras por segundo, mínimo 5 s', () => {
  assert.equal(plan.estimateSpeechSeconds(''), 5);
  assert.equal(plan.estimateSpeechSeconds(Array(100).fill('palabra').join(' ')), 40.6);
});

test('tomasPara y segundosPorToma: una toma cada 3 s por defecto, configurable', () => {
  assert.equal(plan.tomasPara(10), 4);
  assert.equal(plan.tomasPara(9), 3);
  assert.equal(plan.tomasPara(9.004), 3, 'no crea una toma de centésimas');
  assert.equal(plan.tomasPara(2), 1);
  assert.equal(plan.tomasPara(20, 5), 4);
  assert.equal(plan.segundosPorToma(undefined), 3);
  assert.equal(plan.segundosPorToma('2.5'), 2.5);
  assert.equal(plan.segundosPorToma('nada'), 3);
  assert.equal(plan.segundosPorToma(0), 3);
});

test('buildPlan: cambia de toma cada 3 s, reparte la duración exacta y no repite el mismo pedazo', () => {
  const clips = [
    { path: 'a.mp4', tipo: 'video', durationS: 30 },
    { path: 'b.jpg', tipo: 'foto' },
    { path: 'c.mp4', tipo: 'video', durationS: 2 },
    { path: 'd.mp4', tipo: 'video' }
  ];
  const p = plan.buildPlan({ clips, durationS: 31 });
  assert.equal(p.length, 11);
  assert.ok(p.every((t) => t.duration <= 3));
  assert.equal(Math.round(p.reduce((s, t) => s + t.duration, 0) * 100) / 100, 31);
  assert.deepEqual(p.map((t) => t.path).slice(0, 5), ['a.mp4', 'b.jpg', 'c.mp4', 'd.mp4', 'a.mp4']);
  const pedazosDeA = p.filter((t) => t.path === 'a.mp4').map((t) => t.start);
  assert.deepEqual(pedazosDeA, [4.53, 13.59, 22.65], 'tres pedazos distintos repartidos en el video');
  assert.equal(p[2].loop, true, 'un video más corto que la toma se repite');
  assert.deepEqual(p.filter((t) => t.path === 'd.mp4').map((t) => t.start), [0, 2.82], 'duración desconocida: avanza desde el inicio');
  assert.equal(plan.buildPlan({ clips: [clips[0]], durationS: 10, segundosToma: 5 }).length, 2);
  assert.deepEqual(plan.buildPlan({ clips: [clips[0]], durationS: 3 })[0], { path: 'a.mp4', tipo: 'video', start: 13.5, duration: 3, loop: false });
  assert.throws(() => plan.buildPlan({ clips: [], durationS: 10 }), /No hay tomas/);
  assert.throws(() => plan.buildPlan({ clips, durationS: 0 }), /mayor que 0/);
});

test('cuesFromText y toSrt: frases de hasta 5 palabras que cubren todo el audio', () => {
  const cues = plan.cuesFromText('Si contestas tarde, pierdes la cita. Yo te dejo el WhatsApp contestando solo todos los días', 20);
  assert.deepEqual(cues.map((c) => c.text), ['Si contestas tarde,', 'pierdes la cita.', 'Yo te dejo el WhatsApp', 'contestando solo todos los días']);
  assert.equal(cues[0].start, 0);
  assert.equal(cues[cues.length - 1].end, 20);
  for (let i = 1; i < cues.length; i += 1) assert.equal(cues[i].start, cues[i - 1].end);
  assert.deepEqual(plan.cuesFromText('   ', 10), []);
  const srt = plan.toSrt([{ start: 0, end: 1.5, text: 'Hola' }, { start: 3725.25, end: 3726, text: 'Chao' }]);
  assert.equal(srt, '1\n00:00:00,000 --> 00:00:01,500\nHola\n\n2\n01:02:05,250 --> 01:02:06,000\nChao\n');
});
