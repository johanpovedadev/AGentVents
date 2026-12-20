const test = require('node:test');
const assert = require('node:assert/strict');
const { buildReferentesReport, lista, IG_POR_DEFECTO, YOUTUBE_POR_DEFECTO } = require('../../services/social/referentesReport');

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

test('cuentas por defecto: Dan Martell y Alex Hormozi en Instagram y YouTube', () => {
  assert.deepEqual(IG_POR_DEFECTO, ['danmartell', 'hormozi']);
  assert.deepEqual(YOUTUBE_POR_DEFECTO, ['@DanMartell', '@AlexHormozi']);
  assert.deepEqual(lista(' a , b ,', ['x']), ['a', 'b']);
  assert.deepEqual(lista('', ['x']), ['x']);
});

test('un solo mensaje con Instagram, YouTube y el aviso de TikTok', async () => {
  let pedido;
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async (args) => { pedido = args; return virales; },
    probeCompetitors: async (refs, opts) => { assert.deepEqual(refs, YOUTUBE_POR_DEFECTO); assert.equal(opts.key, 'k'); return youtube; }
  });
  assert.equal(pedido.fuente, 'instagram');
  assert.deepEqual(pedido.cuentas, IG_POR_DEFECTO);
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
  await buildReferentesReport({ tenantId: 1 }, {
    env: { REFERENTES_IG: 'otra', REFERENTES_YOUTUBE: '@otro', YOUTUBE_API_KEY: 'k' },
    findVirals: async (a) => { cuentas = a.cuentas; return virales; },
    probeCompetitors: async (refs) => { canales = refs; return youtube; }
  });
  assert.deepEqual(cuentas, ['otra']);
  assert.deepEqual(canales, ['@otro']);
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
  assert.match(nada.texto, /Instagram no se pudo leer: sin red/);
  assert.match(nada.texto, /falta YOUTUBE_API_KEY/);
});

test('un error de YouTube no tumba el reporte', async () => {
  const r = await buildReferentesReport({ tenantId: 1 }, {
    env: { YOUTUBE_API_KEY: 'k' },
    findVirals: async () => virales,
    probeCompetitors: async () => { throw new Error('cuota agotada'); }
  });
  assert.equal(r.ok, true);
  assert.match(r.texto, /YouTube no se pudo leer: cuota agotada/);
});
