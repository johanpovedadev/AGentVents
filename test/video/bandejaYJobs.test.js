const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const queue = require('../../services/publisher/queue');
const { enviarABandeja, textoDelPost } = require('../../services/video/bandeja');
const { registrarPublicacion, registrarBorradores, marcarMedidos } = require('../../services/video/jobs');
const { createFakeDb } = require('../social/fakeDb');

function base() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandeja-'));
  return { dir, d: queue.dirs(path.join(dir, 'publicar')) };
}

test('textoDelPost: titular, guion y hashtags limpios', () => {
  assert.equal(textoDelPost({ titular: ' Hola ', texto: 'Mi agente agenda.', hashtags: ['pilates', '#uñas bogota', '#'] }), 'Hola\n\nMi agente agenda.\n\n#pilates #uñasbogota');
  assert.equal(textoDelPost({ titular: 'T' }), 'T');
  assert.equal(textoDelPost({ titular: 'T', texto: 'lo que dice la voz', descripcion: ' T\n\n🦁 — Lion\nEscribe GUÍA. ', hashtags: ['citas'] }), 'T\n\n🦁 — Lion\nEscribe GUÍA.\n\n#citas', 'con descripción sale la descripción, no el guion');
  assert.equal(textoDelPost({ titular: 'T', texto: 'X', descripcion: '  ' }), 'T\n\nX');
});

test('enviarABandeja: copia el video con su texto, redes y job; Jarvis lo lista', () => {
  const { dir, d } = base();
  const video = path.join(dir, '2026-12-18_citas.mp4');
  fs.writeFileSync(video, 'mp4');
  const nombre = enviarABandeja({ archivo: video, titular: 'Citas', texto: 'Escribe GUÍA.', hashtags: ['pilates'], jobId: 12 }, { d });
  assert.equal(nombre, '2026-12-18_citas.mp4');
  const [item] = queue.list(d);
  assert.equal(item.tipo, 'video');
  assert.deepEqual(item.redes, ['instagram', 'facebook']);
  assert.equal(item.jobId, 12);
  assert.match(item.texto, /^Citas\n\nEscribe GUÍA\.\n\n#pilates$/);

  const sinJob = path.join(dir, 'b.mp4');
  fs.writeFileSync(sinJob, 'mp4');
  enviarABandeja({ archivo: sinJob, titular: 'B', texto: 'x' }, { d });
  assert.equal(queue.get('b.mp4', d).jobId, null);
  const malo = path.join(dir, 'nota.txt');
  fs.writeFileSync(malo, 'x');
  assert.throws(() => enviarABandeja({ archivo: malo, titular: 'x', texto: 'x' }, { d }), /no es un video/);
});

test('jobs: registrar publicación y marcar medidos los de hace más de 7 días', async () => {
  const db = createFakeDb([[/estado = 'medido'/, [{ id: 3 }]]]);
  const now = () => new Date('2026-12-28T12:00:00Z');
  await registrarPublicacion({ jobId: 5, igMediaId: 'ig' }, { db, now });
  assert.match(db.calls[0].sql, /estado = 'publicado'/);
  assert.deepEqual(db.calls[0].params, [5, '2026-12-28T12:00:00.000Z', 'ig', null, null, null]);
  assert.match(db.calls[0].sql, /COALESCE\(\$5, tiktok_publish_id\)/);
  const medidos = await marcarMedidos(1, { db, now });
  assert.deepEqual(medidos, [{ id: 3 }]);
  assert.deepEqual(db.calls[1].params, [1, '2026-12-21T12:00:00.000Z']);
});

test('jobs: sin reloj inyectado usa la hora actual', async () => {
  const db = createFakeDb();
  await registrarPublicacion({ jobId: 1 }, { db });
  await marcarMedidos(1, { db });
  assert.ok(!Number.isNaN(Date.parse(db.calls[0].params[1])));
  assert.ok(!Number.isNaN(Date.parse(db.calls[1].params[1])));
});

test('jobs: borradores subidos quedan esperando tu aprobación con sus ids, sin marcarse publicados', async () => {
  const db = createFakeDb();
  await registrarBorradores({ jobId: 9, tiktokPublishId: 'pub-1' }, { db });
  assert.deepEqual(db.calls[0].params, [9, 'pub-1', null]);
  assert.match(db.calls[0].sql, /WHEN estado = 'armado' THEN 'esperando_aprobacion'/);
  assert.doesNotMatch(db.calls[0].sql, /publicado_at/);
});
