const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../../services/social/registroExperimentos');

function memFs(inicial) {
  const archivos = { ...inicial };
  return { archivos, readFileSync: (p) => archivos[p], writeFileSync: (p, t) => { archivos[p] = t; } };
}

test('veredicto: conteos contra el ruido y tasas en puntos (ADR-071)', () => {
  assert.equal(r.veredicto({ metrica: 'vistas', control: [100], prueba: [300, 400] }).veredicto, 'no se sabe');
  assert.match(r.veredicto({ metrica: 'vistas', control: [100], prueba: [300] }).porque, /faltan datos/);
  assert.equal(r.veredicto({ metrica: 'vistas', control: [100, 120], prueba: [300, 400] }).veredicto, 'sirve');
  assert.equal(r.veredicto({ metrica: 'vistas', control: [100, 120], prueba: [300, 400] }, { ruido: 4 }).veredicto, 'no se sabe');
  assert.equal(r.veredicto({ metrica: 'vistas', control: [300, 400], prueba: [{ reel: 'a', valor: 50 }, { reel: 'b', valor: 60 }] }).veredicto, 'no sirve');
  assert.equal(r.veredicto({ metrica: 'c', control: [0, 0], prueba: [2, 3] }).veredicto, 'sirve', 'de 0 a algo es mejora');
  assert.equal(r.veredicto({ metrica: 'c', control: [0, 0], prueba: [0, 0] }).veredicto, 'no se sabe');
  assert.equal(r.veredicto({ metrica: 'c', control: [3, 3], prueba: [0, 0] }).veredicto, 'no sirve');
  assert.equal(r.veredicto({ metrica: 'v', mejorSi: 'baja', control: [100, 100], prueba: [40, 40] }).veredicto, 'sirve');
  assert.equal(r.veredicto({ metrica: 'v', mejorSi: 'baja', control: [40, 40], prueba: [100, 100] }).veredicto, 'no sirve');
  assert.equal(r.veredicto({ metrica: 'v', mejorSi: 'baja', control: [0, 0], prueba: [5, 5] }).veredicto, 'no sirve');
  const salto = { metrica: 'salto', tipo: 'tasa', mejorSi: 'baja', control: [0.75, 0.8], prueba: [0.6, 0.62] };
  assert.equal(r.veredicto(salto).veredicto, 'sirve');
  assert.match(r.veredicto(salto).porque, /78 % antes y 61 %/);
  assert.equal(r.veredicto({ ...salto, prueba: [0.9, 0.95] }).veredicto, 'no sirve');
  assert.equal(r.veredicto({ ...salto, prueba: [0.74, 0.76] }).veredicto, 'no se sabe');
  assert.equal(r.veredicto({ ...salto, mejorSi: 'sube', prueba: [0.9, 0.95] }).veredicto, 'sirve');
  assert.equal(r.veredicto({ ...salto, mejorSi: 'sube', prueba: [0.5, 0.5] }).veredicto, 'no sirve');
  assert.equal(r.veredicto(null).veredicto, 'no se sabe');
});

test('recalcular, agregar, anotar y resumen', () => {
  let datos = { experimentos: [] };
  datos = r.agregar(datos, { tecnica: 'T', hipotesis: 'H', metrica: 'vistas', probabilidad: 0.4 });
  assert.equal(datos.experimentos[0].id, 'E1');
  assert.throws(() => r.agregar(datos, { tecnica: 'T', hipotesis: '', metrica: 'm' }), /hipotesis/);
  assert.throws(() => r.agregar(datos, { tecnica: 'T', hipotesis: 'H', metrica: 'm', estado: 'raro' }), /Estado/);
  datos = r.agregar({ experimentos: [{ id: 'E2' }] }, { tecnica: 'T', hipotesis: 'H', metrica: 'm' });
  assert.equal(datos.experimentos[1].id, 'E3', 'no repite un id usado');
  let d2 = r.agregar({ experimentos: [] }, { tecnica: 'T', hipotesis: 'H', metrica: 'vistas', probabilidad: 0.4 });
  assert.match(r.resumen(d2.experimentos)[0], /pendiente \(le doy 40 %\)/);
  d2 = r.anotar(d2, 'E1', { lado: 'control', reel: 'a', valor: 100 });
  assert.equal(d2.experimentos[0].estado, 'en curso');
  assert.throws(() => r.anotar(d2, 'E9', { lado: 'control', valor: 1 }), /No existe/);
  assert.throws(() => r.anotar(d2, 'E1', { lado: 'otro', valor: 1 }), /control o prueba/);
  assert.throws(() => r.anotar(d2, 'E1', { lado: 'prueba', valor: 'x' }), /número/);
  let rec = r.recalcular(d2.experimentos);
  assert.equal(rec[0].estado, 'en curso', 'sin datos de prueba sigue en curso');
  d2 = r.anotar(d2, 'E1', { lado: 'control', reel: 'b', valor: 110 });
  d2 = r.anotar(d2, 'E1', { lado: 'prueba', reel: 'c', valor: 300 });
  d2 = r.anotar(d2, 'E1', { lado: 'prueba', reel: 'd', valor: 350 });
  rec = r.recalcular([...d2.experimentos, { id: 'E7', estado: 'pendiente' }, { id: 'E8', estado: 'sirve', cerradoAMano: true }]);
  assert.equal(rec[0].estado, 'sirve');
  assert.equal(rec[1].estado, 'pendiente');
  assert.equal(rec[2].estado, 'sirve');
  const lineas = r.resumen([{ id: 'X', tecnica: 'p', estado: 'pendiente' }, { id: 'Y', tecnica: 's', estado: 'sirve', porque: 'bien' }, { id: 'Z', tecnica: 'q', estado: 'raro' }]);
  assert.match(lineas[0], /^Y s: sirve\. bien/);
  assert.match(lineas[2], /^Z/);
  assert.deepEqual(r.recalcular(), []);
  assert.deepEqual(r.resumen(), []);
});

test('cargar y guardar el archivo; sin registro en el servidor arranca del ejemplo, que no trae cifras (ADR-072)', () => {
  const fs = memFs({ '/r.json': '{"experimentos":[{"id":"E1"}]}', '/v.json': '{"x":1}', '/ej.json': '{"experimentos":[{"id":"E9"}]}' });
  assert.equal(r.cargar({ archivo: '/r.json', fs }).experimentos.length, 1);
  assert.equal(r.cargar({ archivo: '/no.json', fs, ejemplo: '/ej.json' }).experimentos[0].id, 'E9');
  assert.deepEqual(r.cargar({ archivo: '/v.json', fs }).experimentos, []);
  r.guardar({ experimentos: [] }, { archivo: '/n.json', fs });
  assert.match(fs.archivos['/n.json'], /"experimentos": \[\]\n\}\n$/);
  const real = r.cargar({ archivo: '/no-existe.json' });
  assert.ok(real.experimentos.length >= 5);
  for (const e of real.experimentos) {
    for (const campo of ['id', 'tecnica', 'hipotesis', 'metrica', 'estado', 'evidencia', 'acercaCliente']) assert.ok(e[campo], `${e.id} sin ${campo}`);
    assert.ok(r.ESTADOS.includes(e.estado), e.id);
    if (e.estado === 'pendiente') assert.ok(e.probabilidad > 0 && e.probabilidad < 1, `${e.id} sin probabilidad`);
  }
  assert.equal(new Set(real.experimentos.map((e) => e.id)).size, real.experimentos.length, 'ids únicos');
  for (const e of real.experimentos) assert.deepEqual([e.control, e.prueba], [[], []], `${e.id}: el ejemplo del repo no trae cifras de reels`);
  assert.match(r.ARCHIVO, /data[\\/]kaizen[\\/]registro\.json$/, 'el registro de verdad vive en data/, fuera del repo');
});

test('cargar: suma al registro del servidor los experimentos nuevos del ejemplo sin tocar los que tienen números', () => {
  const fs = memFs({
    '/r.json': '{"experimentos":[{"id":"E1","control":[5],"prueba":[9]}]}',
    '/ej.json': '{"experimentos":[{"id":"E1","control":[]},{"id":"E10"}]}'
  });
  const d = r.cargar({ archivo: '/r.json', fs, ejemplo: '/ej.json' });
  assert.deepEqual(d.experimentos.map((e) => e.id), ['E1', 'E10']);
  assert.deepEqual(d.experimentos[0].control, [5], 'el E1 del servidor se queda con sus números');
  const real = r.cargar({ archivo: '/no-existe.json' });
  for (const id of ['E9', 'E10', 'E11', 'E12']) assert.ok(real.experimentos.some((e) => e.id === id), id);
});
