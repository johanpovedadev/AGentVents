const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('../../services/social/horarios');
const { createFakeDb } = require('./fakeDb');

const licensed = async () => ({ success: true });

// Videos inventados de dos cuentas propias. En Bogotá: 7 p. m. = 00:00 UTC del día siguiente.
const filas = [
  { account_id: 1, platform: 'instagram', handle: 'lion', published_at: '2026-12-15T00:10:00Z', views: '400' }, // lun 7:10 p. m.
  { account_id: 1, platform: 'instagram', handle: 'lion', published_at: '2026-12-16T00:40:00Z', views: '300' }, // mar 7:40 p. m.
  { account_id: 1, platform: 'instagram', handle: 'lion', published_at: '2026-12-16T14:00:00Z', views: '100' }, // mar 9 a. m.
  { account_id: 1, platform: 'instagram', handle: 'lion', published_at: '2026-12-17T14:30:00Z', views: '100' }, // mié 9:30 a. m.
  { account_id: 1, platform: 'instagram', handle: 'lion', published_at: '2026-12-18T19:00:00Z', views: '200' }, // jue 2 p. m.
  { account_id: 2, platform: 'youtube', handle: '@lion', published_at: '2026-12-15T00:00:00Z', views: '50' },
  { account_id: 2, platform: 'youtube', handle: '@lion', published_at: '2026-12-16T15:00:00Z', views: '10' },
  { account_id: 2, platform: 'youtube', handle: '@lion', published_at: 'basura', views: '10' },
  { account_id: 3, platform: 'youtube', handle: 'cero', published_at: '2026-12-16T15:00:00Z', views: '0' },
  { account_id: 2, platform: 'youtube', handle: '@lion', published_at: '2026-12-16T15:00:00Z', views: 'x' }
];

test('franja2h y horaBogota', () => {
  assert.equal(h.franja2h(19), '6 p. m. a 8 p. m.');
  assert.equal(h.franja2h(0), '12 a. m. a 2 a. m.');
  assert.equal(h.franja2h(11), '10 a. m. a 12 p. m.');
  assert.equal(h.franja2h(23), '10 p. m. a 12 a. m.');
  assert.deepEqual(h.horaBogota('2026-12-15T00:10:00Z'), { hora: 19, dia: 1 });
  assert.equal(h.horaBogota('nada'), null);
});

test('analizarHorarios: rinde más la noche, frente a lo normal de cada cuenta', () => {
  const r = h.analizarHorarios(filas);
  assert.equal(r.total, 7);
  assert.equal(r.mejoresFranjas[0].nombre, '6 p. m. a 8 p. m.');
  assert.equal(r.mejoresFranjas[0].videos, 3);
  assert.ok(r.mejoresFranjas[0].mediana > 1);
  assert.equal(r.mejorDia.nombre, 'lunes');
  assert.equal(r.avisos.length, 1);
  const texto = h.formatHorarios({ success: true, data: r });
  assert.match(texto, /1\. 6 p\. m\. a 8 p\. m\./);
  assert.match(texto, /Mejor día: lunes/);
});

test('pocos datos: no recomienda una franja con un solo video', () => {
  const r = h.analizarHorarios(filas.slice(0, 1));
  assert.deepEqual(r.mejoresFranjas, []);
  assert.equal(r.mejorDia, null);
  assert.match(h.formatHorarios({ success: true, data: r }), /Ninguna franja/);
  assert.match(h.formatHorarios({ success: true, data: h.analizarHorarios([]) }), /todavía no hay videos/);
  assert.match(h.formatHorarios({ success: false, error: 'Falta el tenant.' }), /Falta el tenant/);
});

test('mejoresHorarios: licencia SOCIAL, filtra por tenant y solo cuentas propias', async () => {
  assert.equal((await h.mejoresHorarios({})).success, false);
  const sinLicencia = await h.mejoresHorarios({ tenantId: 1 }, { requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }) });
  assert.equal(sinLicencia.error, 'sin SOCIAL');
  const db = createFakeDb([[/social\.media/, filas]]);
  const r = await h.mejoresHorarios({ tenantId: 7 }, { requireProduct: licensed, db });
  assert.ok(r.success);
  assert.deepEqual(db.calls[0].params, [7]);
  assert.match(db.calls[0].sql, /a\.tenant_id = \$1/);
  assert.match(db.calls[0].sql, /NOT a\.is_competitor/);
});
