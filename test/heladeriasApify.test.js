const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('../services/heladeriasApify');
const plan = require('../services/followUpPlan');
const lion = require('../services/lionPlatformClient');

// Lugares como los devuelve el actor compass/crawler-google-places (recortados).
const PLACES = [
  { title: 'Helados La Nieve', phoneUnformatted: '+573001112233', totalScore: 4.6, reviewsCount: 120, address: 'Cl 10 #20-30', neighborhood: 'Chapinero', city: 'Bogotá',
    additionalInfo: { 'Opciones de servicio': [{ 'Entrega a domicilio': true }, { 'Para llevar': true }] } },
  { title: 'Gelato Sin Domicilio', phoneUnformatted: '+573004445566', additionalInfo: { 'Opciones de servicio': [{ Domicilio: false }, { 'Consumo en el lugar': true }] } },
  { title: 'Heladería Fijo', phoneUnformatted: '+5716012345', additionalInfo: {} },
  { title: 'Paletería Sin Datos', phone: '300 777 8899', totalScore: 4.2 },
  { title: 'Cerrada', phoneUnformatted: '+573009990000', permanentlyClosed: true },
  { title: 'Ya en el CRM', phoneUnformatted: '+573101234567' },
  { title: 'Helados La Nieve (repetido)', phoneUnformatted: '+57 300 111 2233' }
];

test('delivery: sí / no / desconocido según Google Maps', () => {
  assert.equal(h.delivery(PLACES[0]), 'si');
  assert.equal(h.delivery(PLACES[1]), 'no');
  assert.equal(h.delivery(PLACES[3]), 'desconocido');
  assert.equal(h.delivery({ description: 'Helados artesanales, servicio a domicilio' }), 'si');
  assert.equal(h.delivery({ additionalInfo: { 'Service options': [{ Delivery: true }] } }), 'si');
});

test('toProspect: solo celulares, abiertos y con domicilio posible; fila lista para Lion Platform', () => {
  const row = h.toProspect(PLACES[0], 'Bogotá');
  assert.deepEqual(
    { businessName: row.businessName, phone: row.phone, businessType: row.businessType, source: row.source, zone: row.zone },
    { businessName: 'Helados La Nieve', phone: '573001112233', businessType: 'Heladería', source: 'GOOGLE_MAPS', zone: 'Chapinero' }
  );
  assert.match(row.priorityReason, /⭐ 4\.6 \(120 reseñas\) · domicilio: sí/);
  assert.equal(h.toProspect(PLACES[1]), null, 'Google Maps dice que no hace domicilio');
  assert.equal(h.toProspect(PLACES[2]), null, 'fijo: no sirve para WhatsApp');
  assert.match(h.toProspect(PLACES[3]).priorityReason, /domicilio: por confirmar/);
  assert.equal(h.toProspect(PLACES[4]), null, 'cerrado');
  assert.equal(h.toProspect(null), null);
});

test('importHeladerias: sin repetidos (CRM y lote), en lotes y con resumen', async () => {
  const sent = [];
  const client = {
    listProspects: async () => ({ success: true, data: [{ phone: '3101234567' }] }),
    importProspects: async (rows) => { sent.push(rows); return { success: true, data: { created: rows.length, skipped: 0 } }; }
  };
  const r = await h.importHeladerias({ client, places: PLACES, city: 'Bogotá' });
  assert.equal(r.success, true);
  assert.deepEqual(sent.flat().map((x) => x.businessName), ['Helados La Nieve', 'Paletería Sin Datos']);
  assert.equal(r.created, 2);
  assert.equal(r.conDomicilio, 1);
  assert.deepEqual(r.stats, { encontrados: 7, sinCelular: 2, sinDomicilio: 1, yaEstaban: 2 });
  const txt = h.formatSummary(r, 'Bogotá');
  assert.match(txt, /2 nuevas en el CRM \(1 con domicilio confirmado/);
  assert.match(h.formatSummary({ success: false, error: 'Falta APIFY_TOKEN' }, 'Bogotá'), /Falta APIFY_TOKEN/);
});

test('importHeladerias: muchos lugares van en lotes de 50; errores del CRM se reportan', async () => {
  const many = Array.from({ length: 120 }, (_, i) => ({ title: `H${i}`, phoneUnformatted: `+5730000${String(i).padStart(5, '0')}`, additionalInfo: { 'Opciones de servicio': [{ Domicilio: true }] } }));
  const sizes = [];
  const ok = await h.importHeladerias({ client: { listProspects: async () => ({ success: true, data: [] }), importProspects: async (rows) => { sizes.push(rows.length); return { success: true, data: { created: rows.length, skipped: 1 } }; } }, places: many });
  assert.deepEqual(sizes, [50, 50, 20]);
  assert.equal(ok.skipped, 3);
  const noList = await h.importHeladerias({ client: { listProspects: async () => ({ success: false, error: 'caído' }) }, places: many });
  assert.equal(noList.success, false);
  const failImport = await h.importHeladerias({ client: { listProspects: async () => ({ success: true, data: [] }), importProspects: async () => ({ success: false, error: '500' }) }, places: many });
  assert.deepEqual([failImport.success, failImport.error], [false, '500']);
});

test('fetchPlaces: pide heladerías de la ciudad al actor de Apify (fetch simulado), sin token no llama', async () => {
  let call;
  const ok = await h.fetchPlaces({ token: 't0k', city: 'Santa Marta', max: 30, fetchImpl: async (url, opts) => { call = { url, body: JSON.parse(opts.body) }; return { ok: true, json: async () => PLACES }; } });
  assert.equal(ok.data.length, 7);
  assert.match(call.url, /compass~crawler-google-places\/run-sync-get-dataset-items\?token=t0k/);
  assert.deepEqual([call.body.locationQuery, call.body.maxCrawledPlacesPerSearch, call.body.searchStringsArray[0]], ['Santa Marta, Colombia', 30, 'heladería a domicilio']);
  assert.equal((await h.fetchPlaces({ token: '' })).success, false);
  assert.match((await h.fetchPlaces({ token: 'x', fetchImpl: async () => ({ ok: false, status: 402 }) })).error, /402/);
  assert.match((await h.fetchPlaces({ token: 'x', fetchImpl: async () => { throw new Error('red'); } })).error, /red/);
  assert.deepEqual((await h.fetchPlaces({ token: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({}) }) })).data, []);
});

test('plan de negocios nuevos: las heladerías van primero, luego comida, luego el resto', () => {
  const base = { stage: 'POR_CONTACTAR' };
  const P = [
    { ...base, id: 1, businessName: 'Ferretería Uno', phone: '3001000001', googleRating: 5 },
    { ...base, id: 2, businessName: 'Pizzas Dos', phone: '3001000002', businessType: 'Restaurante', googleRating: 4.9 },
    { ...base, id: 3, businessName: 'Helados La Nieve', phone: '3001000003', businessType: 'Heladería', googleRating: 4.1 },
    { ...base, id: 4, businessName: 'Postres Doña Ana', phone: '3001000004', googleRating: 3.9 }
  ];
  assert.deepEqual(plan.selectNew(P, { today: '2026-12-02', limit: 4 }).map((p) => p.id), [3, 4, 2, 1]);
});

test('primer mensaje a una heladería: la IA sabe que el asistente es para heladerías y no inventa clientes', async () => {
  let prompt = '';
  await plan.writeFirstMessages([{ id: 3, businessName: 'Helados La Nieve', businessType: 'Heladería' }], async (p) => { prompt = p; return 'Hola'; });
  assert.match(prompt, /hecho para heladerías/);
  assert.match(prompt, /No digas que ya trabajas con otras heladerías/);
  await plan.writeFirstMessages([{ id: 1, businessName: 'Ferretería Uno' }], async (p) => { prompt = p; return 'Hola'; });
  assert.ok(!/heladerías/.test(prompt));
});

test('lionPlatformClient.importProspects: sin filas no llama', async () => {
  assert.deepEqual(await lion.importProspects([]), { success: true, data: { created: 0, skipped: 0 } });
});

test('nichos de diciembre y enero: heladerías → comida rápida/asaderos/lechonas → panaderías/pastelerías → otra comida → resto', () => {
  const base = { stage: 'POR_CONTACTAR' };
  const P = [
    { ...base, id: 1, businessName: 'Ferretería Uno', phone: '3002000001', googleRating: 5 },
    { ...base, id: 2, businessName: 'Sushi Dos', phone: '3002000002', businessType: 'Restaurante japonés', googleRating: 5 },
    { ...base, id: 3, businessName: 'Panadería La Espiga', phone: '3002000003', googleRating: 4 },
    { ...base, id: 4, businessName: 'Lechonería Doña Rosa', phone: '3002000004', googleRating: 4 },
    { ...base, id: 5, businessName: 'Asadero El Pollo Feliz', phone: '3002000005', googleRating: 4.5 },
    { ...base, id: 6, businessName: 'Helados Polar', phone: '3002000006', googleRating: 3.5 },
    { ...base, id: 7, businessName: 'Tortas y Buñuelos Mamá', phone: '3002000007', googleRating: 4.8 }
  ];
  assert.deepEqual(plan.selectNew(P, { today: '2026-12-02', limit: 7 }).map((p) => p.id), [6, 5, 4, 7, 3, 2, 1]);
  assert.equal(plan.nicheRank({ businessType: 'Comida rápida' }), 1);
  assert.equal(plan.nicheRank({ businessName: 'Hamburguesas Tito' }), 1);
  assert.equal(plan.nicheRank({ businessType: 'Pastelería' }), 2);
});
