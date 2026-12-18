const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../../services/video/plan');

test('estimateSpeechSeconds: ~2,5 palabras por segundo, mínimo 5 s', () => {
  assert.equal(plan.estimateSpeechSeconds(''), 5);
  assert.equal(plan.estimateSpeechSeconds(Array(100).fill('palabra').join(' ')), 40.6);
});

test('tomasPara: una toma cada ~8 s, entre 3 y 5, sin pasar de los clips', () => {
  assert.equal(plan.tomasPara(10, 10), 3);
  assert.equal(plan.tomasPara(32, 10), 4);
  assert.equal(plan.tomasPara(90, 10), 5);
  assert.equal(plan.tomasPara(90, 2), 2);
  assert.equal(plan.tomasPara(90, 0), 1);
});

test('buildPlan: reparte la duración exacta y toma el pedazo del medio', () => {
  const clips = [
    { path: 'a.mp4', tipo: 'video', durationS: 30 },
    { path: 'b.jpg', tipo: 'foto' },
    { path: 'c.mp4', tipo: 'video', durationS: 4 },
    { path: 'd.mp4', tipo: 'video' }
  ];
  const p = plan.buildPlan({ clips, durationS: 31 });
  assert.equal(p.length, 4);
  assert.equal(Math.round(p.reduce((s, t) => s + t.duration, 0) * 100) / 100, 31);
  assert.deepEqual(p[0], { path: 'a.mp4', tipo: 'video', start: 11.13, duration: 7.75, loop: false });
  assert.deepEqual(p[1], { path: 'b.jpg', tipo: 'foto', start: 0, duration: 7.75, loop: false });
  assert.equal(p[2].loop, true, 'un video más corto que la toma se repite');
  assert.equal(p[3].start, 0, 'duración desconocida: desde el inicio');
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
