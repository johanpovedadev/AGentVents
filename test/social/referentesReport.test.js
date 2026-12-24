const test = require('node:test');
const assert = require('node:assert/strict');
const { buildReferentesReport, lista, llaveYoutube, yaSalioEstaSemana, avisoSinDatos, cuentasNuevas, IG_POR_DEFECTO, YOUTUBE_POR_DEFECTO, BUSQUEDAS_POR_DEFECTO } = require('../../services/social/referentesReport');

// Todo con datos simulados: sin red, sin base de datos y sin IA real (regla 4 del ecosistema).
const virales = {
  success: true,
  data: {
    simulado: true,
    plataforma: 'instagram',
    buscados: 40,
    busqueda: '@danmartell, @hormozi',
    avisos: [],
    ganadores: [{
      author: { handle: 'hormozi' }, metrics: { views: 3000000 }, score: 4.2, base: 'autor', normal: 700000, muestraBase: 30,
      permalink: 'https://www.instagram.com/reel/x/',
      explicacion: { gancho: 'abre con un número', tema: 'empleados', formato: 'pregunta de un dueño', comoAdaptarlo: 'responde la duda de una dueña de pilates' }
    }]
  }
};
const youtube = {
  canales: [{ canal: 'Dan Martell', suscriptores: 2600000, publicaCadaDias: 1, vistasMedianas: 80000, top: [{ vistas: 900000, titulo: 'Cómo comprar de vuelta tu tiempo' }] }],
  temas: { cuenta: { 'agenda y citas': 0 }, huecos: ['agenda y citas'] }
};

// Búsqueda abierta en YouTube: un creador nuevo y uno que ya es referente (no se repite como "nuevo").
const nicho = {
  success: true,
  data: {
    simulado: true, plataforma: 'youtube', buscados: 60, busqueda: 'agendar citas whatsapp', avisos: [],
    ganadores: [
      { author: { handle: 'AgendaFacil' }, metrics: { views: 120000 }, score: 6, base: 'autor', normal: 20000, muestraBase: 12, explicacion: {} },
      { author: { handle: '@DanMartell' }, metrics: { views: 900000 }, score: 3, base: 'autor', normal: 300000, muestraBase: 30, explicacion: {} }
    ]
  }
};

test('cuentas nuevas: solo creadores que no están ya en la lista, sin repetir', () => {
  assert.deepEqual(cuentasNuevas([...nicho.data.ganadores, nicho.data.ganadores[0], { author: {} }], ['danmartell']), ['AgendaFacil']);
  assert.deepEqual(cuentasNuevas(undefined, []), []);
});

test('cuentas por defecto: Dan Martell, Alex Hormozi y Fede Caball en Instagram; los dos primeros en YouTube', () => {
  assert.deepEqual(IG_POR_DEFECTO, ['danmartell', 'hormozi', 'fedecaball']);
  assert.deepEqual(YOUTUBE_POR_DEFECTO, ['@DanMartell', '@AlexHormozi']);
  assert.deepEqual(lista(' a , b ,', ['x']), ['a', 'b']);
  assert.deepEqual(lista('', ['x']), ['x']);
});

test('un solo mensaje con Instagram, YouTube y el aviso de TikTok', async () => {
  const pedidos = [];
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async (args) => { pedidos.push(args); return args.fuente === 'youtube' ? nicho : virales; },
    probeCompetitors: async (refs, opts) => { assert.deepEqual(refs, YOUTUBE_POR_DEFECTO); assert.equal(opts.key, 'k'); return youtube; }
  });
  assert.equal(pedidos[0].fuente, 'instagram');
  assert.deepEqual(pedidos[0].cuentas, IG_POR_DEFECTO);
  assert.equal(pedidos[1].fuente, 'youtube');
  assert.deepEqual(pedidos[1].terms, BUSQUEDAS_POR_DEFECTO);
  assert.match(r.texto, /🔎 Otras cuentas del nicho/);
  assert.match(r.texto, /🆕 Cuentas nuevas que pegaron esta semana: @agendafacil\./);
  assert.deepEqual(r.nuevas, ['AgendaFacil']);
  assert.equal(r.ok, true);
  assert.match(r.texto, /^📊 Reporte semanal de referentes: @danmartell, @hormozi/);
  assert.match(r.texto, /@hormozi · 3\.000\.000 vistas · 4\.2×/);
  assert.match(r.texto, /▶️ YouTube/);
  assert.doesNotMatch(r.texto, /\(prueba\)/);
  assert.match(r.texto, /TikTok: apagado.*de pago/);
});

test('las cuentas del .env reemplazan las de por defecto', async () => {
  let cuentas;
  let canales;
  let terminos;
  await buildReferentesReport({ tenantId: 1 }, {
    env: { REFERENTES_IG: 'otra', REFERENTES_YOUTUBE: '@otro', REFERENTES_BUSQUEDAS: 'uñas, barberías', YOUTUBE_API_KEY: 'k' },
    findVirals: async (a) => { if (a.fuente === 'youtube') { terminos = a.terms; return nicho; } cuentas = a.cuentas; return virales; },
    probeCompetitors: async (refs) => { canales = refs; return youtube; }
  });
  assert.deepEqual(cuentas, ['otra']);
  assert.deepEqual(canales, ['@otro']);
  assert.deepEqual(terminos, ['uñas', 'barberías']);
});

test('si la búsqueda abierta falla, lo demás sigue y se avisa', async () => {
  const r = await buildReferentesReport({ tenantId: 1, busquedas: ['x'] }, {
    env: {},
    findVirals: async (a) => (a.fuente === 'youtube' ? { success: false, error: 'falta YOUTUBE_API_KEY' } : virales)
  });
  assert.equal(r.ok, true);
  assert.match(r.texto, /Otras cuentas del nicho no se pudieron buscar: falta YOUTUBE_API_KEY/);
  assert.doesNotMatch(r.texto, /🆕/);
});

test('si Instagram falla, YouTube igual sale; sin llave de YouTube se avisa', async () => {
  const soloYt = await buildReferentesReport({ tenantId: 1, igCuentas: ['a'], ytCanales: ['@b'] }, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async () => ({ success: false, error: 'Faltan IG_ACCESS_TOKEN' }),
    probeCompetitors: async () => youtube
  });
  assert.equal(soloYt.ok, true);
  assert.match(soloYt.texto, /Instagram no se pudo leer: Faltan IG_ACCESS_TOKEN/);

  const nada = await buildReferentesReport({ tenantId: 1 }, {
    env: {},
    findVirals: async () => { throw new Error('sin red'); },
    probeCompetitors: async () => { throw new Error('no debería llamarse'); }
  });
  assert.equal(nada.ok, false);
  assert.match(nada.texto, /• Instagram: sin red/);
  assert.match(nada.texto, /falta YOUTUBE_API_KEY \(una llave de API de Google Cloud/);
});

test('un error de YouTube no tumba el reporte', async () => {
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async () => virales,
    probeCompetitors: async () => { throw new Error('cuota agotada'); }
  });
  assert.equal(r.ok, true);
  assert.match(r.texto, /YouTube no se pudo leer: Google rechazó la llave YOUTUBE_API_KEY \(cuota agotada\)/);
});

test('sin tenant ni SOCIAL_TENANT_ID usa el 1 (la cuenta de Johan), como la primera corrida en Oracle', async () => {
  const tenants = [];
  const r = await buildReferentesReport({}, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async (a) => { tenants.push(a.tenantId); return a.fuente === 'youtube' ? nicho : virales; },
    probeCompetitors: async () => youtube
  });
  assert.deepEqual(tenants, ['1', '1']);
  assert.equal(r.tenant, '1');
  const otro = await buildReferentesReport({}, { env: { SOCIAL_TENANT_ID: '7' }, findVirals: async () => virales });
  assert.equal(otro.tenant, '7');
});

test('llave de YouTube: YOUTUBE_API_KEY, luego GOOGLE_API_KEY, luego la de la voz', () => {
  assert.deepEqual(llaveYoutube({ YOUTUBE_API_KEY: 'y', GOOGLE_TTS_API_KEY: 't' }), { llave: 'y', nombre: 'YOUTUBE_API_KEY' });
  assert.deepEqual(llaveYoutube({ GOOGLE_API_KEY: 'g', GOOGLE_TTS_API_KEY: 't' }), { llave: 'g', nombre: 'GOOGLE_API_KEY' });
  assert.deepEqual(llaveYoutube({ YOUTUBE_API_KEY: ' ', GOOGLE_TTS_API_KEY: 't' }), { llave: 't', nombre: 'GOOGLE_TTS_API_KEY' });
  assert.equal(llaveYoutube({}), null);
});

test('con solo la llave de la voz, YouTube la usa y si falla dice qué hacer', async () => {
  const env = { GOOGLE_TTS_API_KEY: 't' };
  let llaveUsada;
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env,
    findVirals: async () => virales,
    probeCompetitors: async (refs, opts) => { llaveUsada = opts.key; throw new Error('API key not valid for this API'); }
  });
  assert.equal(llaveUsada, 't');
  assert.equal(env.YOUTUBE_API_KEY, 't', 'los conectores de YouTube la leen de YOUTUBE_API_KEY');
  assert.equal(r.llaveYoutube, 'GOOGLE_TTS_API_KEY');
  assert.match(r.texto, /Google rechazó la llave GOOGLE_TTS_API_KEY \(la de la voz; no hay YOUTUBE_API_KEY\)/);
});

test('sale máximo una vez cada 6 días aunque PM2 la arranque varias veces', () => {
  const jueves = new Date('2026-12-24T23:30:00Z');
  assert.equal(yaSalioEstaSemana(null, jueves), false);
  assert.equal(yaSalioEstaSemana('no es fecha', jueves), false);
  assert.equal(yaSalioEstaSemana('2026-12-24T18:00:00Z', jueves), true, 'dos corridas el mismo día: solo la primera');
  assert.equal(yaSalioEstaSemana('2026-12-20T13:00:00Z', jueves), true, 'el domingo pasado ya salió');
  assert.equal(yaSalioEstaSemana('2026-12-20T13:00:00Z', new Date('2026-12-27T13:00:00Z')), false, 'el domingo siguiente sí sale');
});

test('sin ninguna red leída llega un aviso corto de qué falta, sin "temas que no tocan"', async () => {
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { GOOGLE_TTS_API_KEY: 't' },
    findVirals: async (a) => (a.fuente === 'youtube'
      ? { success: false, error: 'No se pudo buscar en YouTube: Permission denied on the service.' }
      : { success: false, error: 'Faltan IG_ACCESS_TOKEN (o FB_PAGE_ACCESS_TOKEN) e IG_BUSINESS_ACCOUNT_ID en el .env.' }),
    probeCompetitors: async () => ({
      canales: [{ canal: '@DanMartell', error: 'Permission denied on the service.' }, { canal: '@AlexHormozi', error: 'Permission denied on the service.' }],
      temas: { cuenta: {}, huecos: ['agenda y citas'] }
    })
  });
  assert.equal(r.ok, false);
  assert.match(r.texto, /^📊 Referentes: esta semana no pude leer ninguna red, así que no hay reporte\./);
  assert.match(r.texto, /• Instagram: Faltan IG_ACCESS_TOKEN/);
  assert.match(r.texto, /• YouTube: Google rechazó la llave GOOGLE_TTS_API_KEY \(la de la voz; no hay YOUTUBE_API_KEY\) \(Permission denied on the service\.\)/);
  assert.doesNotMatch(r.texto, /NO tocan/);
  assert.doesNotMatch(r.texto, /Búsqueda en YouTube/, 'el mismo motivo de YouTube no se repite');
  assert.equal(r.texto.split('\n').length, 4);
});

test('si YouTube falla pero Instagram sí lee, el reporte sale y dice qué llave rechazó Google', async () => {
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { YOUTUBE_API_KEY: 'y' },
    findVirals: async (a) => (a.fuente === 'youtube' ? { success: false, error: 'x' } : virales),
    probeCompetitors: async () => ({ canales: [{ canal: '@a', error: 'Permission denied on the service.' }], temas: { cuenta: {}, huecos: ['agenda y citas'] } })
  });
  assert.equal(r.ok, true);
  assert.match(r.texto, /YouTube no se pudo leer: Google rechazó la llave YOUTUBE_API_KEY/);
  assert.doesNotMatch(r.texto, /NO tocan/);
  assert.equal(avisoSinDatos(['a']).split('\n')[1], '• a');
});
