const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { correrScript, correrConRegistro, resumenDe } = require('../../services/oficina/envoltura');
const { leerArgs } = require('../../scripts/conRegistro');
const { createFakeDb } = require('../social/fakeDb');

const salidaMuda = { write: () => {} };

function script(codigo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tarea-'));
  const f = path.join(dir, 'tarea.js');
  fs.writeFileSync(f, codigo);
  return f;
}

test('correrScript: corre la tarea de verdad, guarda lo que imprime y su código de salida', async () => {
  const bien = await correrScript(script("console.log('📝 Reporte del blog: 2 entradas para mejorar'); console.log('detalle');"), [], { salida: salidaMuda });
  assert.equal(bien.success, true);
  assert.match(bien.texto, /Reporte del blog: 2 entradas/);
  const mal = await correrScript(script('process.exitCode = 3;'), [], { salida: salidaMuda });
  assert.deepEqual([mal.success, mal.error], [false, 'terminó con código 3']);
  const args = await correrScript(script('console.log(process.argv.slice(2).join(","));'), ['--telegram', 'x'], { salida: salidaMuda });
  assert.match(args.texto, /--telegram,x/);
  const roto = await correrScript('x.js', [], { spawnImpl: () => {
    const { EventEmitter } = require('node:events');
    const h = new EventEmitter();
    h.stdout = new EventEmitter();
    setImmediate(() => h.emit('error', new Error('no se pudo arrancar')));
    return h;
  } });
  assert.deepEqual([roto.success, roto.error], [false, 'no se pudo arrancar']);
});

test('resumenDe: salida o solo estado (ventas no guarda su mensaje)', () => {
  assert.equal(resumenDe({ success: true, texto: 'Enviados a Ana y Luis' }, 'estado'), 'Terminó bien');
  assert.equal(resumenDe({ success: false, error: 'código 1', texto: 'x' }, 'estado'), 'Falló: código 1');
  assert.equal(resumenDe({ success: true, texto: 'Reporte listo' }, 'salida'), 'Reporte listo');
  assert.equal(resumenDe({ success: true, texto: '  ' }, 'salida'), 'Terminó bien');
  assert.equal(resumenDe({ success: false, error: 'código 2', texto: '' }, 'salida'), 'Falló: código 2');
});

test('correrConRegistro: anota la corrida con el job y el resumen según el modo', async () => {
  const db = createFakeDb();
  await correrConRegistro({ job: 'ventas-313', script: 's.js', modo: 'estado' }, { db, correr: async () => ({ success: true, texto: 'Mandé a Ana' }) });
  assert.deepEqual(db.calls[0].params, ['ventas-313', null]);
  assert.equal(db.calls[1].params[2], 'Terminó bien', 'no guarda nombres de clientes');
  const db2 = createFakeDb();
  const r = await correrConRegistro({ job: 'blog-reporte', script: 's.js', args: ['--telegram'] }, { db: db2, correr: async (s, a) => ({ success: false, error: `falló ${s} ${a}`, texto: '' }) });
  assert.equal(r.success, false);
  assert.deepEqual(db2.calls[1].params.slice(1, 3), ['FAILED', 'Falló: falló s.js --telegram']);
});

test('leerArgs: job, --solo-estado opcional, script y sus argumentos', () => {
  assert.deepEqual(leerArgs(['blog-reporte', 'scripts/blogReporte.js', '--telegram']), { job: 'blog-reporte', script: 'scripts/blogReporte.js', args: ['--telegram'], modo: 'salida' });
  assert.deepEqual(leerArgs(['ventas-313', '--solo-estado', 'scripts/enviarPlanVentas.js']), { job: 'ventas-313', script: 'scripts/enviarPlanVentas.js', args: [], modo: 'estado' });
  assert.throws(() => leerArgs(['solo-job']), /Uso:/);
  assert.throws(() => leerArgs([]), /Uso:/);
});
