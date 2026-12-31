const test = require('node:test');
const assert = require('node:assert/strict');
const { conRegistro, resumir, MAX_RESUMEN } = require('../../services/oficina/registro');
const { catalogo, guardarCatalogo, AGENTES } = require('../../services/oficina/catalogo');
const { main } = require('../../scripts/registrarAgentes');
const { createFakeDb } = require('../social/fakeDb');

test('resumir: primera línea sin emojis de adorno, recortada a 300', () => {
  assert.equal(resumir('🎬 Video del día con el león listo para revisar.\nTitular: x'), 'Video del día con el león listo para revisar.');
  assert.equal(resumir('\n\n  📊 ⚠️ Analista: 3 videos'), 'Analista: 3 videos');
  assert.equal(resumir('¿Qué pasó?'), '¿Qué pasó?');
  assert.equal(resumir(null), '');
  const largo = resumir('a'.repeat(400));
  assert.equal(largo.length, MAX_RESUMEN);
  assert.ok(largo.endsWith('…'));
});

test('conRegistro: anota RUNNING y luego OK con resumen y ✅ pendiente', async () => {
  const db = createFakeDb();
  const r = await conRegistro({ db, job: 'video', tenantId: 1 }, async () => ({ success: true, data: { archivo: 'v.mp4' } }), {
    resumen: () => '🎬 Video listo\nmás', esperaAprobacion: (x) => Boolean(x.data.archivo)
  });
  assert.equal(r.success, true);
  assert.match(db.calls[0].sql, /INSERT INTO social\.job_run \(job, tenant_id\)/);
  assert.deepEqual(db.calls[0].params, ['video', 1]);
  assert.deepEqual(db.calls[1].params, [101, 'OK', 'Video listo', true, null, null]);
});

test('conRegistro: un fallo queda FAILED; una excepción se anota y se relanza; sin base trabaja igual', async () => {
  const db = createFakeDb();
  await conRegistro({ db, job: 'estudio' }, async () => ({ success: false, error: 'sin licencia SOCIAL' }), { esperaAprobacion: () => true });
  assert.deepEqual(db.calls[1].params, [101, 'FAILED', 'sin licencia SOCIAL', false, null, null], 'un fallo nunca espera ✅');
  const db2 = createFakeDb();
  await assert.rejects(conRegistro({ db: db2, job: 'video' }, async () => { throw new Error('FFmpeg no está'); }), /FFmpeg no está/);
  assert.deepEqual(db2.calls[1].params, [101, 'FAILED', 'Error: FFmpeg no está', false, null, null]);
  assert.deepEqual(await conRegistro({ db: null, job: 'x' }, async () => ({ success: true })), { success: true });
  const caida = { query: async () => { throw new Error('base caída'); } };
  assert.deepEqual(await conRegistro({ db: caida, job: 'x' }, async () => ({ success: true })), { success: true }, 'si no puede anotar, el agente sigue');
  const sinId = { query: async () => [] };
  assert.deepEqual(await conRegistro({ db: sinId, job: 'x' }, async () => null), null);
  let llamadas = 0;
  const cierreCaido = { query: async () => { llamadas += 1; if (llamadas === 1) return [{ id: 5 }]; throw new Error('x'); } };
  assert.deepEqual(await conRegistro({ db: cierreCaido, job: 'x' }, async () => ({ success: true })), { success: true });
});

test('catálogo: hora tomada de PM2 (el estudio solo los lunes) y upsert en social.agente', async () => {
  const c = catalogo();
  assert.deepEqual(c.map((a) => a.job), ['collect', 'inbox', 'estudio', 'video', 'analista', 'referentes', 'youtube-comentarios',
    'blog-reporte', 'blog-agente', 'seguimientos', 'ventas-313', 'informe-ventas', 'salon', 'carruseles', 'selector-reels', 'reels-programados', 'kaizen', 'ganadores', 'informe-marketing']);
  const ecosystem = require('../../deploy/oracle/ecosystem.oracle.config');
  const jobsEnPm2 = new Set(ecosystem.tareas.map((t) => t.job).filter(Boolean));
  for (const j of jobsEnPm2) assert.ok(c.some((a) => a.job === j), `el job ${j} de PM2 está en el catálogo`);
  const por = Object.fromEntries(c.map((a) => [a.job, a]));
  assert.equal(por.video.cron, '0 9 * * *');
  assert.equal(por.estudio.cron, '0 9 * * 1');
  assert.equal(por.analista.cron, '30 7 * * 1');
  assert.equal(por.collect.cron, '47 6 * * *');
  assert.equal(por['ventas-313'].cron, '35 9 * * 1-5');
  assert.equal(por['blog-reporte'].cron, '50 5 * * 4');
  assert.equal(por.salon.cron, '*/15 7-22 * * *');
  assert.equal(por['selector-reels'].cron, '40 6 * * *');
  assert.ok(c.every((a) => a.activo));
  assert.ok(c.every((a) => a.haciendo && a.haciendo.length <= 200), 'cada botsito dice qué hace mientras trabaja');
  const sinTarea = catalogo([]);
  assert.equal(sinTarea[0].activo, false);
  assert.equal(sinTarea[0].cron, null);
  const db = createFakeDb();
  assert.equal(await guardarCatalogo(db), AGENTES.length);
  assert.match(db.calls[0].sql, /ON CONFLICT \(job\) DO UPDATE/);
  assert.deepEqual(db.calls[3].params.slice(0, 2), ['video', 4]);
  assert.match(await main({ db: createFakeDb() }), /19 agentes registrados/);
});

test('conRegistro con Lion: lo devuelto no espera tu ✅ y guarda el motivo; lo aprobado sí', async () => {
  const devuelto = { veredicto: 'devuelto', motivos: ['la descripción no invita a escribir GUÍA'], notas: ['va sin voz'] };
  const db = createFakeDb();
  await conRegistro({ db, job: 'video' }, async () => ({ success: true }), { esperaAprobacion: () => true, revision: () => devuelto });
  assert.deepEqual(db.calls[1].params.slice(3), [false, 'devuelto', 'la descripción no invita a escribir GUÍA; va sin voz']);
  const db2 = createFakeDb();
  await conRegistro({ db: db2, job: 'video' }, async () => ({ success: true }), { esperaAprobacion: () => true, revision: () => ({ veredicto: 'aprobado', motivos: [], notas: [] }) });
  assert.deepEqual(db2.calls[1].params.slice(3), [true, 'aprobado', null]);
});
