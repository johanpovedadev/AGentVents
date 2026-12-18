const test = require('node:test');
const assert = require('node:assert/strict');
const { findVirals, scoreVideos, explainSimulated, geminiExplainer, defaultExplainer, formatVirals } = require('../../services/social/viralFinder');
const { createFakeDb } = require('./fakeDb');

function video(id, handle, views, extra = {}) {
  return {
    platformMediaId: id, caption: 'POV: contestas el WhatsApp a las 10 pm #pilates', permalink: `https://t/${id}`,
    publishedAt: null, durationS: 20, author: { handle, followers: 1000 },
    metrics: { views, likes: 10, comments: 1, shares: 1, saves: 1, reach: null }, ...extra
  };
}

const licensed = async () => ({ success: true });

function tiktokFake({ mode = 'apify', enabled = true, videos = [], error } = {}) {
  return {
    mode: () => mode,
    enabled: () => enabled,
    disabledReason: () => 'TikTok está apagado.',
    searchVideos: async () => { if (error) throw new Error(error); return videos; }
  };
}

test('scoreVideos: compara contra la mediana del autor (3+ videos) o del lote, sin duplicados', () => {
  const lista = [
    video('a1', 'ana', 1000), video('a2', 'ana', 1200), video('a3', 'ana', 9000),
    video('b1', 'beto', 50000),
    video('a1', 'ana', 1000),
    video('c1', null, null, { author: null }),
    null
  ];
  const s = scoreVideos(lista);
  assert.equal(s.length, 5);
  const a3 = s.find((v) => v.platformMediaId === 'a3');
  assert.equal(a3.base, 'autor');
  assert.equal(a3.score, 7.5);
  assert.equal(a3.clase, 'ganador');
  assert.equal(a3.vistasPorSeguidor, 9);
  const b1 = s.find((v) => v.platformMediaId === 'b1');
  assert.equal(b1.base, 'lote', 'un autor con 1 video se compara contra el lote');
  const c1 = s.find((v) => v.platformMediaId === 'c1');
  assert.equal(c1.score, null);
  assert.equal(c1.clase, 'sin_datos');
  assert.equal(c1.vistasPorSeguidor, null);
  assert.equal(s[0].platformMediaId, 'b1', 'ordenado de mayor a menor score');
  assert.deepEqual(scoreVideos(undefined), []);
});

test('explicación simulada: gancho, tema y formato por reglas, sin IA', async () => {
  const e = await explainSimulated(video('x', 'a', 1));
  assert.equal(e.gancho, 'POV: contestas el WhatsApp a las 10 pm');
  assert.equal(e.tema, 'contestar WhatsApp');
  assert.match(e.formato, /POV/);
  assert.match(e.comoAdaptarlo, /GUÍA/);
  assert.equal(e.fuente, 'simulada');
  const formatos = ['Tutorial de agenda', 'Mi día en el estudio', 'El error que me hacía perder', 'Algo bonito'];
  const r = await Promise.all(formatos.map((caption) => explainSimulated({ caption })));
  assert.deepEqual(r.map((x) => x.formato), ['tutorial corto', 'un día en la vida', 'error común', 'historia corta']);
  assert.equal(r[3].tema, 'tema general del negocio');
  assert.equal((await explainSimulated({ caption: '#solohashtags' })).gancho, null);
});

test('explicación con Gemini: usa un cliente inyectado (nunca tokens reales en pruebas)', async () => {
  let prompt;
  class FakeGemini {
    getGenerativeModel() {
      return { generateContent: async (p) => { prompt = p; return { response: { text: () => '{"gancho":"G","tema":"T","formato":"F","comoAdaptarlo":"C"}' } }; } };
    }
  }
  const e = await geminiExplainer({ apiKey: 'k', Gemini: FakeGemini })({ caption: 'hola' });
  assert.deepEqual(e, { gancho: 'G', tema: 'T', formato: 'F', comoAdaptarlo: 'C', fuente: 'gemini' });
  assert.match(prompt, /No pongas cifras/);
  class Vacio { getGenerativeModel() { return { generateContent: async () => ({ response: { text: () => '{}' } }) }; } }
  assert.equal((await geminiExplainer({ apiKey: 'k', Gemini: Vacio })({})).gancho, null);
  assert.equal(defaultExplainer({}), explainSimulated, 'sin ALLOW_REAL_AI=1 siempre simulada');
  assert.notEqual(defaultExplainer({ ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'k' }), explainSimulated);
});

test('findVirals: exige tenant y licencia SOCIAL (falla cerrado)', async () => {
  assert.match((await findVirals({}, { requireProduct: licensed })).error, /Falta el tenant/);
  const sinLicencia = await findVirals({ tenantId: 2, terms: ['x'], fuente: 'tiktok' }, { requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }), tiktok: tiktokFake() });
  assert.equal(sinLicencia.error, 'sin SOCIAL');
});

test('findVirals: TikTok apagado no busca; error de búsqueda se explica', async () => {
  const apagado = await findVirals({ tenantId: 1, terms: ['x'], fuente: 'tiktok' }, { requireProduct: licensed, tiktok: tiktokFake({ mode: 'apagado', enabled: false }) });
  assert.equal(apagado.error, 'TikTok está apagado.');
  const falla = await findVirals({ tenantId: 1, terms: ['x'], fuente: 'tiktok' }, { requireProduct: licensed, tiktok: tiktokFake({ error: 'sin saldo' }) });
  assert.match(falla.error, /No se pudo buscar en TikTok: sin saldo/);
});

test('findVirals real: guarda solo los ganadores con tenant_id y explicación', async () => {
  const db = createFakeDb();
  const videos = [video('a1', 'ana', 1000), video('a2', 'ana', 1100), video('a3', 'ana', 1200), video('a4', 'ana', 8000)];
  const result = await findVirals({ tenantId: 7, terms: ['citas'], hashtags: ['#pilates'], top: 3, fuente: 'tiktok' }, { db, requireProduct: licensed, tiktok: tiktokFake({ videos }), explain: explainSimulated });
  assert.equal(result.success, true);
  assert.equal(result.data.ganadores.length, 1);
  assert.equal(result.data.busqueda, 'citas, #pilates');
  const inserts = db.calls.filter((c) => /INSERT INTO social\.viral_video/.test(c.sql));
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].params[0], 7, 'tenant_id primero');
  assert.equal(inserts[0].params[1], 'a4');
  assert.equal(inserts[0].params[16].fuente, 'simulada');
  assert.equal(inserts[0].params[17], 'tiktok', 'guarda la plataforma');
});

test('findVirals simulado: nunca escribe en la base; si la IA falla usa reglas y lo avisa', async () => {
  const db = createFakeDb();
  const videos = [video('a1', 'ana', 1000), video('a2', 'ana', 1000), video('a3', 'ana', 1000), video('a4', 'ana', 5000), video('a5', 'ana', 4000)];
  const result = await findVirals({ tenantId: 1, hashtags: ['uñas'], top: 0, fuente: 'tiktok' }, {
    db, requireProduct: licensed, tiktok: tiktokFake({ mode: 'simulado', enabled: false, videos }), explain: async () => { throw new Error('cuota'); }
  });
  assert.equal(result.data.simulado, true);
  assert.equal(result.data.ganadores.length, 1, 'top mínimo 1');
  assert.match(result.data.ganadores[0].explicacion.aviso, /La IA falló \(cuota\)/);
  assert.equal(db.calls.length, 0);
  const texto = formatVirals(result);
  assert.match(texto, /SIMULADO/);
  assert.match(texto, /5\.000 vistas · 5× lo normal de su cuenta/);
  assert.match(texto, /https:\/\/t\/a4/);
});

test('formatVirals: sin ganadores y datos faltantes', () => {
  const vacio = formatVirals({ data: { simulado: false, buscados: 3, ganadores: [], busqueda: 'x' } });
  assert.match(vacio, /Ninguno se salió de lo normal/);
  const raro = formatVirals({ data: { simulado: false, buscados: 1, busqueda: 'x', ganadores: [{ author: null, metrics: { views: null }, score: 3, base: 'lote', permalink: null }] } });
  assert.match(raro, /@\? · s\/d vistas · 3× lo normal de su búsqueda/);
  assert.match(raro, /Gancho: s\/d/);
});

test('findVirals con YouTube: fuente gratis por defecto, guarda platform youtube y lo dice en el texto', async () => {
  const db = createFakeDb();
  const videos = [video('y1', 'canal', 1000), video('y2', 'canal', 1000), video('y3', 'canal', 1000), video('y4', 'canal', 9000)];
  const antes = process.env.VIRALES_FUENTE;
  delete process.env.VIRALES_FUENTE;
  try {
    const result = await findVirals({ tenantId: 3, terms: ['agendar citas'] }, {
      db, requireProduct: licensed, youtube: tiktokFake({ mode: 'api', videos }), tiktok: tiktokFake({ error: 'no debía usarse' }), explain: explainSimulated
    });
    assert.equal(result.success, true);
    assert.equal(result.data.plataforma, 'youtube');
    const insert = db.calls.find((c) => /INSERT INTO social\.viral_video/.test(c.sql));
    assert.equal(insert.params[17], 'youtube');
    assert.match(formatVirals(result), /Virales de YouTube/);
  } finally {
    if (antes === undefined) delete process.env.VIRALES_FUENTE; else process.env.VIRALES_FUENTE = antes;
  }
});

test('findVirals: VIRALES_FUENTE elige la fuente; una fuente desconocida se rechaza; el error nombra la red', async () => {
  const antes = process.env.VIRALES_FUENTE;
  process.env.VIRALES_FUENTE = 'tiktok';
  try {
    const r = await findVirals({ tenantId: 1, terms: ['x'] }, { requireProduct: licensed, tiktok: tiktokFake({ mode: 'apagado', enabled: false }) });
    assert.equal(r.error, 'TikTok está apagado.');
  } finally {
    if (antes === undefined) delete process.env.VIRALES_FUENTE; else process.env.VIRALES_FUENTE = antes;
  }
  const rara = await findVirals({ tenantId: 1, terms: ['x'], fuente: 'myspace' }, { requireProduct: licensed });
  assert.match(rara.error, /Fuente de virales desconocida: myspace/);
  const falla = await findVirals({ tenantId: 1, terms: ['x'], fuente: 'youtube' }, { requireProduct: licensed, youtube: tiktokFake({ error: 'cuota agotada' }) });
  assert.match(falla.error, /No se pudo buscar en YouTube: cuota agotada/);
});

test('findVirals con Instagram: busca por cuentas, avisa las que no se leyeron y corta la búsqueda guardada a 300', async () => {
  const db = createFakeDb();
  const videos = [video('i1', 'curiosfer', 1000), video('i2', 'curiosfer', 1100), video('i3', 'curiosfer', 900), video('i4', 'curiosfer', 7000)];
  videos.avisos = ['@personal: debe ser una cuenta Business o Creator'];
  let pedido;
  const ig = { ...tiktokFake({ mode: 'api', videos }), searchVideos: async (q) => { pedido = q; return videos; } };
  const largas = Array.from({ length: 40 }, (_, i) => `cuenta_larga_${i}`);
  const result = await findVirals({ tenantId: 4, cuentas: ['@curiosfer', 'personal', ...largas], fuente: 'instagram' }, {
    db, requireProduct: licensed, instagram: ig, explain: explainSimulated
  });
  assert.deepEqual(pedido.cuentas.slice(0, 2), ['@curiosfer', 'personal']);
  assert.equal(result.data.plataforma, 'instagram');
  assert.deepEqual(result.data.avisos, videos.avisos);
  assert.match(result.data.busqueda, /^@curiosfer, @personal/);
  const insert = db.calls.find((c) => /INSERT INTO social\.viral_video/.test(c.sql));
  assert.equal(insert.params[17], 'instagram');
  assert.equal(insert.params[15].length, 300);
  const texto = formatVirals(result);
  assert.match(texto, /Virales de Instagram/);
  assert.match(texto, /No se pudieron leer: @personal/);
  const vacio = formatVirals({ data: { plataforma: 'instagram', simulado: false, buscados: 0, ganadores: [], busqueda: '@x', avisos: ['@x: falla'] } });
  assert.match(vacio, /Ninguno se salió de lo normal esta vez\.\n⚠️ No se pudieron leer: @x: falla/);
});
