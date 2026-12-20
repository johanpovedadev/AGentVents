const test = require('node:test');
const assert = require('node:assert/strict');
const { tenantPropio } = require('../services/negocioPropio');

function cliente({ tenants = [], lista = true, crear = true, prender = true } = {}) {
  const llamadas = [];
  return {
    llamadas,
    listTenants: async () => (lista ? { success: true, data: tenants } : { success: false, error: 'sin red' }),
    createTenant: async (body) => { llamadas.push(['crear', body]); return crear ? { success: true, data: { id: 7 } } : { success: false, error: 'slug repetido' }; },
    updateTenantProducts: async (id, productos) => { llamadas.push(['prender', id, productos]); return prender ? { success: true } : { success: false, error: '403' }; }
  };
}

test('tenantPropio: SOCIAL_TENANT_ID del .env manda y no toca Lion Platform', async () => {
  const c = cliente();
  assert.deepEqual(await tenantPropio({ env: { SOCIAL_TENANT_ID: ' 9 ' }, client: c }), { success: true, id: '9', accion: 'del .env' });
  assert.deepEqual(c.llamadas, []);
});

test('tenantPropio: busca el negocio "lion"; si ya tiene SOCIAL no cambia nada', async () => {
  const c = cliente({ tenants: [{ id: 1, slug: 'mundo-helados', products: ['BOT', 'CRM'] }, { id: 4, slug: 'lion', products: ['SOCIAL'] }] });
  assert.deepEqual(await tenantPropio({ env: {}, client: c }), { success: true, id: '4', accion: 'ya estaba' });
  assert.deepEqual(c.llamadas, []);
});

test('tenantPropio: si Lion existe sin SOCIAL, le suma SOCIAL sin quitarle lo que tenía', async () => {
  const c = cliente({ tenants: [{ id: 4, slug: 'Lion', products: ['CRM'] }] });
  assert.deepEqual(await tenantPropio({ env: {}, client: c }), { success: true, id: '4', accion: 'licencia prendida' });
  assert.deepEqual(c.llamadas, [['prender', 4, ['CRM', 'SOCIAL']]]);
  const sinLista = cliente({ tenants: [{ id: 4, slug: 'lion' }] });
  await tenantPropio({ env: {}, client: sinLista });
  assert.deepEqual(sinLista.llamadas, [['prender', 4, ['SOCIAL']]]);
  const r = await tenantPropio({ env: {}, client: cliente({ tenants: [{ id: 4, slug: 'lion', products: [] }], prender: false }) });
  assert.match(r.error, /No pude prender las redes \(SOCIAL\) en el negocio "lion": 403/);
});

test('tenantPropio: si no existe, crea "Lion" con SOCIAL; nunca cae en el negocio 1', async () => {
  const c = cliente({ tenants: [{ id: 1, slug: 'mundo-helados', products: ['BOT', 'CRM'] }] });
  assert.deepEqual(await tenantPropio({ env: {}, client: c }), { success: true, id: '7', accion: 'creado' });
  assert.deepEqual(c.llamadas, [['crear', { name: 'Lion', slug: 'lion', products: ['SOCIAL'] }]]);
  const otro = cliente({ tenants: {} });
  await tenantPropio({ env: { SOCIAL_TENANT_SLUG: 'mi-marca' }, client: otro });
  assert.deepEqual(otro.llamadas, [['crear', { name: 'mi-marca', slug: 'mi-marca', products: ['SOCIAL'] }]]);
  assert.match((await tenantPropio({ env: {}, client: cliente({ crear: false }) })).error, /No pude crear el negocio "lion".*slug repetido/);
  assert.match((await tenantPropio({ env: {}, client: cliente({ lista: false }) })).error, /No pude buscar el negocio "lion" en Lion Platform: sin red/);
});
