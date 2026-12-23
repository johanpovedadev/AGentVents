const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const salon = require('../../services/salon/salon');
const queue = require('../../services/publisher/queue');

const licensed = async () => ({ success: true });

function bandeja() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'salon-bandeja-'));
  const d = queue.dirs(base);
  queue.ensure(d);
  return d;
}

function maestroArchivo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salon-maestro-'));
  const f = path.join(dir, '2026-12-20_citas.mp4');
  fs.writeFileSync(f, 'video');
  return f;
}

/** Base falsa: responde según la consulta y guarda las llamadas. */
function dbFalsa({ activos = [], maestros = [], medido = [], ultimo = [], listos = [], versiones = [], errorPrevio = null } = {}) {
  const calls = [];
  let jobs = 100;
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/estado = ANY/.test(sql)) return activos;
      if (/FROM social\.video_job\s+WHERE tenant_id = \$1 AND es_prueba_de IS NULL/.test(sql) || /AND id = \$2/.test(sql)) return maestros;
      if (/estado = 'medido' ORDER BY medido_at/.test(sql)) return medido;
      if (/INSERT INTO social\.experimento/.test(sql)) return [{ id: 7 }];
      if (/INSERT INTO social\.video_job/.test(sql)) { jobs += 1; return [{ id: jobs }]; }
      if (/ORDER BY created_at DESC LIMIT 1/.test(sql)) return ultimo;
      if (/estado = 'publicado' AND publicado_at <= \$2/.test(sql)) return listos;
      if (/WHERE tenant_id = \$1 AND experimento_id = \$2 ORDER BY id/.test(sql)) return versiones;
      if (/SELECT error FROM social\.experimento/.test(sql)) return [{ error: errorPrevio }];
      return [];
    }
  };
}

function depsArmado(extra = {}) {
  const corridas = [];
  return {
    corridas,
    deps: {
      requireProduct: licensed,
      run: async (args) => { corridas.push(args); fs.writeFileSync(args[args.length - 1], 'mp4'); },
      probe: async () => 30,
      d: bandeja(),
      env: { SALON_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'salon-dir-')) },
      ...extra
    }
  };
}

const MAESTRO = (archivo) => ({ id: 55, titular: 'El error que te hace perder citas', texto: 'Primera frase. Segunda frase.', tema: 'citas', archivo, formato: 'personaje' });

test('planearVersiones: estilos = los 6 con el mismo gancho; ganchos = un estilo con los 5 ganchos', () => {
  const e = salon.planearVersiones({ ronda: 'estilos' });
  assert.equal(e.length, 6);
  assert.ok(e.every((v) => v.gancho === 'original'));
  assert.ok(salon.planearVersiones({ ronda: 'estilos', ganchoId: 'nicho' }).every((v) => v.gancho === 'nicho'));
  const g = salon.planearVersiones({ ronda: 'ganchos', estilo: 'comic' });
  assert.deepEqual(g.map((v) => v.gancho), ['original', 'problema', 'dos-opciones', 'promesa', 'nicho']);
  assert.ok(g.every((v) => v.estilo === 'comic'));
  assert.throws(() => salon.planearVersiones({ ronda: 'x' }), /estilos" o "ganchos/);
  assert.throws(() => salon.planearVersiones({ ronda: 'estilos', ganchoId: 'nada' }), /No conozco el gancho/);
  assert.throws(() => salon.planearVersiones({ ronda: 'ganchos' }), /falta el estilo/);
  assert.ok(salon.GANCHOS.every((x) => !x.texto || !/\d{2,} centros/.test(x.texto)), 'ningún gancho trae una cifra inventada');
});

test('decidirGanador: gana con 20 % sobre la segunda y el mínimo de vistas; si no, sin ganador', () => {
  const v = (estilo, views, avg = null) => ({ estilo, gancho: 'original', metricas: { views, avgWatchS: avg } });
  const claro = salon.decidirGanador([v('vector', 300), v('comic', 900), v('pixel', 500)]);
  assert.equal(claro.ganador.estilo, 'comic');
  assert.equal(claro.mediana, 500);
  assert.match(salon.decidirGanador([v('a', 500), v('b', 450)]).motivo, /Empate/);
  assert.match(salon.decidirGanador([v('a', 50), v('b', 10)]).motivo, /menos de 100/);
  assert.match(salon.decidirGanador([v('a', null), v('b', 900)]).motivo, /al menos 2/);
  assert.match(salon.decidirGanador(null).motivo, /al menos 2/);
  assert.equal(salon.decidirGanador([v('a', 400, 3), v('b', 400, 9)], { minVistas: 100, ventaja: 1 }).ganador.estilo, 'b', 'empate de vistas: gana el más visto en promedio');
});

test('agruparLotes: las piezas de un lote son UNA tarjeta con un ✅ para todas; lo demás queda igual', () => {
  const lote = (n, estilo, aprobado = false) => ({ archivo: `salon-7-${n}-${estilo}-original.mp4`, lote: { experimento: 7, estilo, gancho: 'original', ronda: 'estilos' }, aprobado, bytes: 10, prueba: 'MANUAL' });
  const out = salon.agruparLotes([{ archivo: 'post.jpg' }, lote(1, 'vector'), lote(2, 'chat')]);
  assert.equal(out.length, 2);
  const t = out[0];
  assert.equal(t.tipo, 'lote');
  assert.equal(t.archivo, 'salon-7-1-vector-original.mp4');
  assert.deepEqual(t.redes, ['instagram']);
  assert.equal(t.bytes, 20);
  assert.match(t.texto, /Salón de pruebas #7: 2 versiones/);
  assert.match(t.texto, /1\. Vector plano · gancho original/);
  assert.match(t.texto, /Con ✅ salen TODAS como reels de prueba/);
  assert.equal(out[1].archivo, 'post.jpg');
  const ya = salon.agruparLotes([lote(1, 'vector', true)]);
  assert.match(ya[0].texto, /Ya tiene tu ✅/);
  assert.match(salon.agruparLotes([{ ...lote(1, 'comic'), lote: { experimento: 8, estilo: 'comic', gancho: 'nicho', ronda: 'ganchos' } }])[0].texto, /ronda de ganchos[\s\S]*Tu recepcionista/);
  assert.deepEqual(salon.agruparLotes(undefined), []);
});

test('armarLote: 6 versiones del maestro, en la bandeja como UN lote de reels de prueba, con mosaico; nunca publica', async () => {
  const archivo = maestroArchivo();
  const db = dbFalsa({ maestros: [MAESTRO(archivo)] });
  const { deps, corridas } = depsArmado({ db });
  const r = await salon.armarLote({ tenantId: 1 }, deps);
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.armado, true);
  assert.equal(r.data.ronda, 'estilos');
  assert.equal(r.data.versiones.length, 6);
  assert.equal(corridas.length, 7, '6 versiones + el mosaico');
  const items = queue.list(deps.d);
  assert.equal(items.length, 6);
  assert.ok(items.every((it) => it.lote.experimento === 7 && it.prueba === 'MANUAL' && it.redes.join() === 'instagram' && !it.aprobado));
  assert.ok(items.every((it) => it.texto.startsWith('El error que te hace perder citas')), 'el texto del post es el mismo en todas');
  const insertJob = db.calls.find((c) => /INSERT INTO social\.video_job/.test(c.sql));
  assert.deepEqual(insertJob.params.slice(6), [55, 7, 'vector', 'original'], 'es prueba del maestro, del experimento 7');
  const fin = db.calls.find((c) => /estado = 'esperando_aprobacion', versiones/.test(c.sql));
  assert.equal(JSON.parse(fin.params[1]).length, 6);
  assert.match(r.data.mosaico, /mosaico-7\.mp4$/);
  const ass = fs.readFileSync(path.join(deps.env.SALON_DIR, '7', 'salon-7-5-chat-original.ass'), 'utf8');
  assert.match(ass, /,Gancho,,0,0,0,,.*El error que te hace/, 'sin gancho nuevo, el gancho es el titular del maestro');
  const texto = salon.formatLote(r);
  assert.match(texto, /armé 6 versiones de "El error que te hace perder citas" \(ronda de estilos\)/);
  assert.match(texto, /Abre \/publicar en Jarvis: es UNA tarjeta/);
});

test('armarLote: después de una ronda de estilos con ganador sigue la de ganchos en ese estilo', async () => {
  const archivo = maestroArchivo();
  const db = dbFalsa({ maestros: [MAESTRO(archivo)], medido: [{ ronda: 'estilos', ganador_estilo: 'pizarra' }] });
  const { deps } = depsArmado({ db });
  const r = await salon.armarLote({ tenantId: 1 }, deps);
  assert.equal(r.data.ronda, 'ganchos');
  assert.deepEqual(r.data.versiones.map((v) => v.estilo), Array(5).fill('pizarra'));
  assert.deepEqual(await salon.siguienteRonda(dbFalsa({ medido: [{ ronda: 'ganchos', ganador_estilo: null }] }), 1), { ronda: 'estilos' });
});

test('armarLote: no arma si hay un lote en curso, si no hay maestro, sin licencia o con opciones malas', async () => {
  const archivo = maestroArchivo();
  const { deps } = depsArmado({ db: dbFalsa({ activos: [{ id: 3, estado: 'publicado' }], maestros: [MAESTRO(archivo)] }) });
  assert.match((await salon.armarLote({ tenantId: 1 }, deps)).data.motivo, /lote en curso \(#3, publicado\)/);
  const forzado = await salon.armarLote({ tenantId: 1, forzar: true, ronda: 'estilos', gancho: 'promesa' }, deps);
  assert.equal(forzado.data.versiones.length, 6);
  const sinMaestro = depsArmado({ db: dbFalsa({ maestros: [{ ...MAESTRO('/no/existe.mp4') }] }) }).deps;
  assert.match((await salon.armarLote({ tenantId: 1 }, sinMaestro)).data.motivo, /No encontré/);
  const porId = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)] }) }).deps;
  assert.equal((await salon.armarLote({ tenantId: 1, jobId: 55 }, porId)).success, true);
  assert.match((await salon.armarLote({}, deps)).error, /tenant/);
  assert.equal((await salon.armarLote({ tenantId: 1 }, { ...deps, requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }) })).error, 'sin SOCIAL');
  assert.match((await salon.armarLote({ tenantId: 1 }, { ...deps, env: { SALON_GRADUACION: 'YA' } })).error, /MANUAL o SS_PERFORMANCE/);
  const ok = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)] }) }).deps;
  assert.match((await salon.armarLote({ tenantId: 1, ronda: 'ganchos' }, ok)).error, /falta el estilo/);
  assert.match((await salon.armarLote({ tenantId: 1 }, { ...ok, probe: async () => null })).error, /duración/);
});

test('armarLote: si FFmpeg falla en casi todo, el experimento queda en error y no deja piezas sueltas', async () => {
  const archivo = maestroArchivo();
  const db = dbFalsa({ maestros: [MAESTRO(archivo)] });
  let n = 0;
  const { deps } = depsArmado({
    db,
    run: async (args) => { n += 1; if (n > 1) throw new Error('ffmpeg roto'); fs.writeFileSync(args[args.length - 1], 'mp4'); }
  });
  const r = await salon.armarLote({ tenantId: 1 }, deps);
  assert.equal(r.success, false);
  assert.match(r.error, /no pudo armar el lote #7[\s\S]*ffmpeg roto/);
  assert.equal(queue.list(deps.d).length, 0);
  assert.ok(db.calls.some((c) => /estado = 'error'/.test(c.sql)));
  assert.match(salon.formatLote(r), /Salón de pruebas: El salón no pudo/);
});

test('armarLote: sin mosaico el lote igual queda listo, con aviso', async () => {
  const archivo = maestroArchivo();
  const { deps } = depsArmado({
    db: dbFalsa({ maestros: [MAESTRO(archivo)] }),
    run: async (args) => { if (args.join(' ').includes('xstack')) throw new Error('sin xstack'); fs.writeFileSync(args[args.length - 1], 'mp4'); }
  });
  const r = await salon.armarLote({ tenantId: 1 }, deps);
  assert.equal(r.data.mosaico, null);
  assert.match(salon.formatLote(r), /⚠️ El mosaico de vista previa no salió: sin xstack/);
  assert.match(salon.formatLote({ success: true, data: { armado: false, motivo: 'nada' } }), /Salón de pruebas: nada/);
});

test('aprobarLote y descartarLote: un ✅ o un ❌ vale para todas las piezas del lote', async () => {
  const archivo = maestroArchivo();
  const { deps } = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)] }) });
  await salon.armarLote({ tenantId: 1 }, deps);
  const db = dbFalsa();
  const ok = await salon.aprobarLote(7, { d: deps.d, db, now: () => new Date('2026-12-21T12:00:00Z') });
  assert.equal(ok.success, true);
  assert.match(ok.mensaje, /Lote #7 aprobado: el salón sube las 6 versiones/);
  assert.ok(queue.list(deps.d).every((it) => it.aprobado));
  assert.deepEqual(db.calls[0].params, [7, '2026-12-21T12:00:00.000Z']);
  assert.match((await salon.aprobarLote(99, { d: deps.d })).error, /ya no está/);
  const malaDb = { query: async () => { throw new Error('caída'); } };
  assert.equal((await salon.aprobarLote(7, { d: deps.d, db: malaDb })).success, true, 'si la base falla, la bandeja manda');
  const des = await salon.descartarLote(7, { d: deps.d, db });
  assert.deepEqual(des, { success: true, descartadas: 6 });
  assert.equal(queue.list(deps.d).length, 0);
  assert.equal(fs.readdirSync(deps.d.rejected).filter((f) => f.endsWith('.lote')).length, 6, 'el .lote se va con su video');
});

test('subirAprobados: sube cada pieza como reel de prueba y marca el lote publicado; si algo falla, reintenta sin repetir el aviso', async () => {
  const archivo = maestroArchivo();
  const { deps } = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)] }) });
  await salon.armarLote({ tenantId: 1 }, deps);
  await salon.aprobarLote(7, { d: deps.d });
  const llamadas = [];
  let fallar = true;
  const publishQueued = async (name, redes, { d }) => {
    llamadas.push([name, redes]);
    if (fallar && name.includes('-2-')) return { success: false, resultados: { instagram: { success: false, error: 'IG dijo no' } } };
    queue.markPublished(name, d);
    return { success: true };
  };
  const db = dbFalsa({ errorPrevio: null });
  const r1 = await salon.subirAprobados({ ...deps, db, publishQueued });
  assert.equal(llamadas.length, 6);
  assert.ok(llamadas.every(([, redes]) => redes.join() === 'instagram'));
  assert.equal(r1[0].publicado, false);
  assert.match(r1[0].fallas[0], /IG dijo no/);
  assert.equal(r1[0].repetido, false);
  const r2 = await salon.subirAprobados({ ...deps, db: dbFalsa({ errorPrevio: r1[0].fallas.join(' | ') }), publishQueued });
  assert.equal(r2[0].repetido, true, 'mismo error: no se vuelve a avisar');
  assert.equal(salon.formatCiclo({ success: true, data: { subidas: r2 } }), '');
  fallar = false;
  const db3 = dbFalsa();
  const r3 = await salon.subirAprobados({ ...deps, db: db3, publishQueued });
  assert.deepEqual(r3, [{ experimentoId: 7, publicado: true, piezas: 1 }]);
  assert.ok(db3.calls.some((c) => /estado = 'publicado', publicado_at/.test(c.sql)));
  assert.deepEqual(await salon.subirAprobados({ ...deps, db: db3, publishQueued }), [], 'sin piezas aprobadas no hace nada');
});

test('medir: a las 72 h pide las métricas de cada versión, decide el ganador y lo anota', async () => {
  const db = dbFalsa({
    listos: [{ id: 7, ronda: 'estilos' }],
    versiones: [
      { id: 1, estilo: 'vector', gancho_id: 'original', ig_media_id: 'a' },
      { id: 2, estilo: 'comic', gancho_id: 'original', ig_media_id: 'b' },
      { id: 3, estilo: 'chat', gancho_id: 'original', ig_media_id: null }
    ]
  });
  const vistas = { a: 200, b: 1000 };
  const metricasReel = async (id) => ({ views: id ? vistas[id] : null, reach: 10, saves: null, shares: 1, avgWatchS: 4.2 });
  const r = await salon.medir(1, { db, metricasReel, now: () => new Date('2026-12-24T12:00:00Z'), env: {} });
  assert.equal(r[0].decision.ganador.estilo, 'comic');
  assert.match(r[0].veredicto, /Ganó Cómic · gancho original con 1000 vistas/);
  const corte = db.calls.find((c) => /publicado_at <= \$2/.test(c.sql));
  assert.equal(corte.params[1], '2026-12-21T12:00:00.000Z', '72 horas antes');
  const upd = db.calls.find((c) => /estado = 'medido', medido_at = now\(\), resultados/.test(c.sql));
  assert.deepEqual(upd.params.slice(2, 4), ['comic', null]);
  const msg = salon.formatCiclo({ success: true, data: { subidas: [], medidas: r, armado: null } });
  assert.match(msg, /🏆 Lote #7 \(ronda de estilos\): Ganó Cómic/);
  assert.match(msg, /1\. Cómic · gancho original: 1000 vistas, 10 personas, sin dato guardados, 1 compartidos, 4\.2 s/);
  assert.match(msg, /Siguiente: la ronda de ganchos/);
  const empate = await salon.medir(1, { db: dbFalsa({ listos: [{ id: 8, ronda: 'ganchos' }], versiones: [{ id: 1, estilo: 'comic', gancho_id: 'nicho', ig_media_id: 'x' }] }), metricasReel, env: { SALON_HORAS_MEDIR: '48' } });
  assert.match(empate[0].veredicto, /Sin ganador claro/);
});

test('ciclo: sube, mide y arma solo cuando no hay lote en curso y pasaron los días entre rondas', async () => {
  const archivo = maestroArchivo();
  const base = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)], ultimo: [] }) }).deps;
  const r = await salon.ciclo({ tenantId: 1 }, { ...base, publishQueued: async () => ({ success: true }) });
  assert.equal(r.data.armado.data.armado, true);
  assert.match(salon.formatCiclo(r), /Salón de pruebas #7: armé 6 versiones/);
  const reciente = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)], ultimo: [{ created_at: new Date().toISOString() }] }) }).deps;
  assert.equal((await salon.ciclo({ tenantId: 1 }, reciente)).data.armado, null, 'la ronda anterior es de hoy');
  const apagado = depsArmado({ db: dbFalsa({ maestros: [MAESTRO(archivo)] }), env: { SALON_AUTO: '0' } }).deps;
  assert.equal((await salon.ciclo({ tenantId: 1 }, apagado)).data.armado, null);
  assert.match((await salon.ciclo({}, base)).error, /tenant/);
  assert.equal((await salon.ciclo({ tenantId: 1 }, { ...base, requireProduct: async () => ({ success: false, error: 'no' }) })).error, 'no');
  assert.match(salon.formatCiclo({ success: false, error: 'x' }), /Salón de pruebas: x/);
  assert.match(salon.formatCiclo({ success: true, data: { armado: { success: false, error: 'falló' } } }), /⚠️ Salón: falló/);
  assert.match(salon.formatCiclo({ success: true, data: { subidas: [{ experimentoId: 7, publicado: true, piezas: 6 }] } }), /ya salieron como reels de prueba/);
  assert.match(salon.formatCiclo({ success: true, data: { subidas: [{ experimentoId: 7, publicado: false, fallas: ['a: x'], repetido: false }] } }), /no salió todo/);
});

test('opcionesEnv: valores por defecto y lo que se puede cambiar', () => {
  const o = salon.opcionesEnv({});
  assert.deepEqual([o.auto, o.horasMedir, o.cadaDias, o.minVistas, o.graduacion], [true, 72, 3, 100, 'MANUAL']);
  const c = salon.opcionesEnv({ SALON_AUTO: '0', SALON_HORAS_MEDIR: '48', SALON_CADA_DIAS: 'x', SALON_GRADUACION: 'ss_performance', SALON_DIR: '/s' });
  assert.deepEqual([c.auto, c.horasMedir, c.cadaDias, c.graduacion, c.dir], [false, 48, 3, 'SS_PERFORMANCE', '/s']);
});

test('armarLote: con un maestro de historia en primera persona y largo, aplica las lecciones del primer video', async () => {
  const archivo = maestroArchivo();
  const db = dbFalsa({ maestros: [{ ...MAESTRO(archivo), titular: 'Vivía AMARRADO a mi negocio' }] });
  const { deps } = depsArmado({ db, probe: async () => 45 });
  const r = await salon.armarLote({ tenantId: 1 }, deps);
  assert.equal(r.success, true, r.error);
  assert.ok(r.data.versiones.every((v) => v.gancho === 'problema'), 'los 6 estilos van con el gancho del problema');
  assert.match(r.data.avisos[0], /historia en primera persona; .* gancho del problema/);
  assert.match(r.data.avisos[1], /dura 45 s; la lección del primer video dice 15 a 20 s/);
  assert.match(salon.formatLote(r), /⚠️ El gancho del video/);

  const forzado = await salon.armarLote({ tenantId: 1, gancho: 'nicho', forzar: true }, depsArmado({ db: dbFalsa({ maestros: [{ ...MAESTRO(maestroArchivo()), titular: 'Vivía AMARRADO a mi negocio' }] }) }).deps);
  assert.ok(forzado.data.versiones.every((v) => v.gancho === 'nicho'), 'si dices el gancho, manda el tuyo');
  assert.deepEqual(forzado.data.avisos, []);
});
