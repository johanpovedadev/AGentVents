// Blog en Oracle (ADR-019): Google y la IA son falsos (sin red y sin tokens reales).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const googleAuth = require('../../services/blog/googleAuth');
const { crearSearchConsole, periodos } = require('../../services/blog/searchConsole');
const { crearAdsense, leerTotales } = require('../../services/blog/adsense');
const { crearBlogger, linkEditor } = require('../../services/blog/blogger');
const { crearPlanificador, activo, configAds } = require('../../services/blog/keywordPlanner');
const blogReport = require('../../services/blog/blogReport');
const blogIA = require('../../services/blog/blogIA');
const agente = require('../../services/blog/blogAgent');
const autorizar = require('../../scripts/blogAutorizar');
const reporteCli = require('../../scripts/blogReporte');
const agenteCli = require('../../scripts/blogAgente');
const publicarCli = require('../../scripts/blogPublicar');

const HOY = new Date('2026-12-24T10:50:00Z');
const ENV = { YOUTUBE_CLIENT_ID: 'cid', YOUTUBE_CLIENT_SECRET: 'sec', GOOGLE_BLOG_REFRESH_TOKEN: 'rt' };

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
}

function respuesta(status, body) {
  return { ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), json: async () => body };
}

/** Sesión de Google falsa: responde según la URL y guarda lo que se pidió. */
function sesionFalsa(rutas) {
  const llamadas = [];
  return {
    llamadas,
    async pedir(url, opts = {}) {
      llamadas.push({ url, ...opts });
      for (const [patron, fn] of rutas) {
        if (patron.test(`${opts.method || 'GET'} ${url}`)) return typeof fn === 'function' ? fn(url, opts) : fn;
      }
      throw new Error(`ruta no simulada: ${opts.method || 'GET'} ${url}`);
    }
  };
}

const ENTRADAS = [
  { id: 'p1', title: 'Cómo llegar a Salto de los Micos desde Bogotá', url: 'https://rutadeviajelion.blogspot.com/2025/01/como-llegar-salto-micos.html', published: '2025-01-10T00:00:00Z', updated: '2025-06-01T00:00:00Z', labels: ['viajes'] },
  { id: 'p2', title: 'WhatsApp Business Web', url: 'https://rutadeviajelion.blogspot.com/2026/07/whatsapp-web.html', published: '2026-07-01T00:00:00Z', updated: '2026-07-01T00:00:00Z' },
  { id: 'p3', title: 'Termales recién arreglados', url: 'https://rutadeviajelion.blogspot.com/2025/03/termales.html', published: '2025-03-01T00:00:00Z', updated: '2026-12-01T00:00:00Z' },
  { id: 'p4', title: 'Entrada olvidada', url: 'https://rutadeviajelion.blogspot.com/2024/01/olvidada.html', published: '2024-01-01T00:00:00Z', updated: '2024-01-01T00:00:00Z' }
];

function filas(lista) {
  return { rows: lista.map(([k, clicks, impressions, ctr, position]) => ({ keys: k ? [k] : undefined, clicks, impressions, ctr, position })) };
}

function rutasGoogle({ adsenseFalla = false } = {}) {
  const u = (e) => ENTRADAS.find((x) => x.id === e).url;
  return [
    [/POST .*searchAnalytics\/query/, (url, { body }) => {
      const actual = body.startDate === periodos(HOY).actual.inicio;
      if (body.dimensionFilterGroups) return filas([['salto de los micos como llegar', 30, 900, 0.03, 6], ['salto de los micos precio', 5, 300, 0.01, 9]]);
      if (!body.dimensions) return filas([[null, actual ? 150 : 100, actual ? 9000 : 8000, actual ? 0.016 : 0.012, 14.2]]);
      if (body.dimensions[0] === 'page') {
        return filas(actual
          ? [[u('p2'), 80, 2000, 0.04, 4], [u('p1'), 20, 3000, 0.0066, 11], [u('p3'), 10, 2500, 0.004, 12]]
          : [[u('p2'), 50, 1800, 0.03, 5], [u('p1'), 22, 2900, 0.007, 11]]);
      }
      return filas(actual ? [['whatsapp web', 60, 1500, 0.04, 3]] : [['whatsapp web', 40, 1400, 0.03, 4]]);
    }],
    [/GET .*adsense.*\/accounts$/, () => { if (adsenseFalla) throw new Error('sin permiso de AdSense'); return { accounts: [{ name: 'accounts/pub-1' }] }; }],
    [/GET .*reports:generate\?dateRange=LAST_7_DAYS/, { headers: [{ name: 'ESTIMATED_EARNINGS', currencyCode: 'USD' }, { name: 'PAGE_VIEWS' }], totals: { cells: [{ value: '0.05' }, { value: '120' }] } }],
    [/GET .*reports:generate\?dateRange=LAST_28_DAYS/, { headers: [{ name: 'ESTIMATED_EARNINGS', currencyCode: 'USD' }, { name: 'PAGE_VIEWS' }], totals: { cells: [{ value: '0.21' }, { value: '550' }] } }],
    [/GET .*\/posts\?status=live/, (url) => (url.includes('pageToken') ? { items: ENTRADAS.slice(2) } : { items: ENTRADAS.slice(0, 2), nextPageToken: 'n2' })],
    [/GET .*\/posts\/p1$/, { id: 'p1', title: ENTRADAS[0].title, url: ENTRADAS[0].url, content: '<p>Para llegar al Salto de los Micos sales de Bogotá por la vía a Villeta. La entrada cuesta $10.000 (por confirmar). Hay buses desde la Terminal del Salitre.</p>', labels: ['viajes'] }],
    [/POST .*\/posts\?isDraft=true/, (url, { body }) => ({ id: 'b9', title: body.title })],
    [/GET .*\/posts\/b9$/, { id: 'b9', title: 'Nuevo título', content: '<p>nuevo</p>', labels: ['viajes', 'propuesta-actualizacion'] }],
    [/PATCH .*\/posts\/p1$/, (url, { body }) => ({ id: 'p1', url: ENTRADAS[0].url, labels: body.labels })],
    [/DELETE .*\/posts\/b9$/, {}],
    [/POST .*\/posts\/b7\/publish$/, { id: 'b7', url: 'https://rutadeviajelion.blogspot.com/2026/12/nueva.html' }]
  ];
}

function apisFalsas(opts) {
  return agente.servicios({ env: {}, sesion: sesionFalsa(rutasGoogle(opts)) });
}

// ---------- Conexión de Google ----------

test('googleAuth: modos, credenciales de YouTube por defecto y motivo cuando falta algo', () => {
  assert.equal(googleAuth.mode({}), 'apagado');
  assert.equal(googleAuth.mode({ BLOG_GOOGLE: 'Simulado' }), 'simulado');
  assert.equal(googleAuth.mode(ENV), 'api');
  assert.deepEqual(googleAuth.credenciales({ ...ENV, GOOGLE_BLOG_CLIENT_ID: ' otro ' }).clientId, 'otro');
  assert.match(googleAuth.motivoApagado({}), /cliente OAuth/);
  assert.match(googleAuth.motivoApagado({ YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b' }), /autorizar_google_blog\.bat/);
});

test('googleAuth: el enlace pide acceso sin vencer y solo los 4 permisos del blog', () => {
  const u = new URL(googleAuth.urlAutorizacion({ env: ENV, redirectUri: 'http://127.0.0.1:8765/', state: 's1' }));
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.equal(u.searchParams.get('prompt'), 'consent');
  assert.equal(u.searchParams.get('state'), 's1');
  assert.equal(u.searchParams.get('scope').split(' ').length, 4);
  assert.match(u.searchParams.get('scope'), /webmasters\.readonly/);
  assert.throws(() => googleAuth.urlAutorizacion({ env: {}, redirectUri: 'x', state: 's' }), /cliente OAuth/);
});

test('googleAuth: canjea el código y renueva el pase una sola vez (se guarda en memoria)', async () => {
  let n = 0;
  const f = async (url, opts) => {
    n += 1;
    const body = String(opts.body);
    if (body.includes('authorization_code')) return respuesta(200, { refresh_token: 'nuevo', scope: 'a b' });
    if (body.includes('refresh_token=rt')) return respuesta(200, { access_token: 'at', expires_in: 3600 });
    return respuesta(200, { ok: true, url });
  };
  assert.deepEqual(await googleAuth.canjearCodigo('c', { env: ENV, redirectUri: 'r', fetchImpl: f }), { refreshToken: 'nuevo', scope: 'a b' });
  const s = googleAuth.crearSesionGoogle({ env: ENV, fetchImpl: f });
  assert.equal(await s.accessToken(), 'at');
  assert.equal(await s.accessToken(), 'at');
  assert.equal(n, 2);
  assert.deepEqual(await s.pedir('https://x/y', { method: 'POST', body: { a: 1 } }), { ok: true, url: 'https://x/y' });
});

test('googleAuth: errores de Google llegan claros y con status, sin mostrar llaves', async () => {
  await assert.rejects(googleAuth.canjearCodigo('c', { env: ENV, redirectUri: 'r', fetchImpl: async () => respuesta(400, { error: 'invalid_grant' }) }), /invalid_grant/);
  const sinToken = googleAuth.crearSesionGoogle({ env: { YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b' } });
  await assert.rejects(sinToken.accessToken(), /autorizar/);
  const vencido = googleAuth.crearSesionGoogle({ env: ENV, fetchImpl: async () => respuesta(400, 'no es json') });
  await assert.rejects(vencido.accessToken(), (e) => e.status === 400 && /no es json/.test(e.message));
  const f = async (url, opts) => (String(opts.body || '').includes('refresh_token') ? respuesta(200, { access_token: 'at' }) : respuesta(403, { error: { message: 'Forbidden' } }));
  await assert.rejects(googleAuth.crearSesionGoogle({ env: ENV, fetchImpl: f }).pedir('https://x'), (e) => e.status === 403 && e.message === 'Forbidden');
});

// ---------- APIs ----------

test('searchConsole: periodos de 28 días que terminan hace 3 y consultas por página', async () => {
  assert.deepEqual(periodos(HOY), { actual: { inicio: '2026-11-24', fin: '2026-12-21' }, anterior: { inicio: '2026-10-27', fin: '2026-11-23' } });
  const s = sesionFalsa(rutasGoogle());
  const sc = crearSearchConsole({ sesion: s });
  const r = await sc.resumen(HOY);
  assert.equal(r.totales.actual.clics, 150);
  assert.equal(r.paginas.actual.length, 3);
  const q = await sc.consultasDePagina(ENTRADAS[0].url, HOY);
  assert.equal(q[0].clave, 'salto de los micos como llegar');
  assert.match(s.llamadas[0].url, /rutadeviajelion\.blogspot\.com%2F/);
  const vacio = crearSearchConsole({ sesion: { pedir: async () => ({}) } });
  assert.equal((await vacio.resumen(HOY)).totales.actual.clics, 0);
});

test('adsense: lee ganancias y vistas de 7 y 28 días; sin cuenta da error', async () => {
  const a = await crearAdsense({ sesion: sesionFalsa(rutasGoogle()) }).resumen();
  assert.deepEqual(a.dias7, { ganancias: 0.05, vistas: 120, moneda: 'USD' });
  assert.equal(a.dias28.vistas, 550);
  assert.deepEqual(leerTotales({}), { ganancias: null, vistas: null, moneda: null });
  assert.equal(leerTotales({ headers: [{ name: 'PAGE_VIEWS' }], totals: { cells: [{ value: 'x' }] } }).vistas, null);
  await assert.rejects(crearAdsense({ sesion: { pedir: async () => ({}) } }).resumen(), /no tiene AdSense/);
});

test('blogger: lista con páginas, lee, guarda borrador y publica', async () => {
  const s = sesionFalsa(rutasGoogle());
  const b = crearBlogger({ sesion: s });
  assert.equal((await b.listarEntradas()).length, 4);
  assert.match((await b.obtener('p1')).html, /Villeta/);
  const d = await b.crearBorrador({ titulo: 'T', html: '<p>x</p>' });
  assert.deepEqual(d, { id: 'b9', editor: linkEditor('8423672150327242355', 'b9') });
  const p = await b.publicar({ borradorId: 'b9', entradaId: 'p1' });
  assert.equal(p.url, ENTRADAS[0].url);
  const patch = s.llamadas.find((l) => l.method === 'PATCH');
  assert.deepEqual(patch.body.labels, ['viajes'], 'la etiqueta de propuesta no queda en la entrada publicada');
  assert.ok(s.llamadas.some((l) => l.method === 'DELETE'));
  assert.equal((await b.publicar({ borradorId: 'b7' })).url, 'https://rutadeviajelion.blogspot.com/2026/12/nueva.html');
  const vacia = crearBlogger({ sesion: { pedir: async () => ({}) } });
  assert.deepEqual(await vacia.listarEntradas(), []);
  assert.equal((await vacia.obtener('z')).html, '');
});

test('planificador de Google Ads: apagado sin token de desarrollador; con token pide ideas para Colombia', async () => {
  assert.equal(activo({}), false);
  assert.equal((await crearPlanificador({ sesion: {}, env: {} }).ideas(['x'])).activo, false);
  const env = { GOOGLE_ADS_DEVELOPER_TOKEN: 'dt', GOOGLE_ADS_CUSTOMER_ID: '123-456-7890', GOOGLE_ADS_LOGIN_CUSTOMER_ID: '999' };
  assert.deepEqual(configAds(env), { developerToken: 'dt', customerId: '1234567890', loginCustomerId: '999', version: 'v21' });
  let pedido = null;
  const sesion = { pedir: async (url, opts) => { pedido = { url, ...opts }; return { results: [{ text: 'a', keywordIdeaMetrics: { avgMonthlySearches: '10', competition: 'LOW' } }, { text: 'b', keywordIdeaMetrics: { avgMonthlySearches: '900' } }, { text: 'c' }] }; } };
  const r = await crearPlanificador({ sesion, env }).ideas(['salto de los micos']);
  assert.equal(r.ideas[0].texto, 'b');
  assert.equal(r.ideas[2].promedioMensual, null);
  assert.match(pedido.url, /v21\/customers\/1234567890:generateKeywordIdeas/);
  assert.equal(pedido.headers['login-customer-id'], '999');
  assert.deepEqual(pedido.body.geoTargetConstants, ['geoTargetConstants/2170']);
  const sinLogin = await crearPlanificador({ sesion: { pedir: async (u, o) => { pedido = o; return {}; } }, env: { GOOGLE_ADS_DEVELOPER_TOKEN: 'd', GOOGLE_ADS_CUSTOMER_ID: '1' } }).ideas(['x']);
  assert.deepEqual(sinLogin.ideas, []);
  assert.equal(pedido.headers['login-customer-id'], undefined);
});

// ---------- Reporte ----------

test('reporte: compara periodos, da prioridad a las guías de cómo llegar y no toca lo actualizado hace poco', async () => {
  const dir = tmp();
  const r = await agente.correrReporte({ env: {}, hoy: HOY, dir, apis: apisFalsas() });
  assert.equal(r.ok, true);
  const rep = r.reporte;
  assert.equal(rep.totales.cambioClicsPct, 50);
  assert.equal(rep.ganadores[0].entradaId, 'p2');
  assert.equal(rep.recomendaciones[0].entradaId, 'p1', 'la guía de cómo llegar va primero');
  assert.ok(rep.recomendaciones[0].prioridad);
  assert.ok(!rep.oportunidades.some((p) => p.entradaId === 'p3'), 'termales se actualizó hace menos de 60 días');
  assert.equal(rep.noFuncionan.total, 1);
  assert.equal(rep.consultas[0].cambioClics, 20);
  assert.equal(rep.adsense.dias28.ganancias, 0.21);
  assert.ok(fs.existsSync(r.archivo));
  assert.equal(blogReport.ultimoReporte({ dir }).fecha, '2026-12-24');
  assert.match(r.texto, /Clics 150 \(\+50%\)/);
  assert.match(r.texto, /guía de cómo llegar/);
  assert.match(r.texto, /AdSense: 7 días 0\.05 USD/);
  assert.match(r.texto, /Publicar sigue esperando tu sí/);
});

test('reporte: si AdSense falla sigue sin esa parte; sin Google autorizado no llama a nada', async () => {
  const r = await agente.correrReporte({ env: { BLOG_PRIORIDAD: '' }, hoy: HOY, dir: tmp(), apis: apisFalsas({ adsenseFalla: true }) });
  assert.equal(r.reporte.adsense, null);
  assert.match(r.texto, /AdSense no se pudo leer: sin permiso de AdSense/);
  assert.deepEqual(r.reporte.prioridad, []);
  const apagado = await agente.correrReporte({ env: {} });
  assert.equal(apagado.ok, false);
  assert.match(apagado.motivo, /cliente OAuth/);
  assert.equal(blogReport.ultimoReporte({ dir: path.join(tmp(), 'no-existe') }), null);
});

test('reporte: textos para casos sin oportunidades, sin ganadores y AdSense sin dato', () => {
  const sc = {
    periodos: periodos(HOY),
    totales: { actual: { clics: 0, impresiones: 0, ctr: 0, posicion: 0 }, anterior: { clics: 0, impresiones: 0, ctr: 0, posicion: 0 } },
    paginas: { actual: [], anterior: [] },
    consultas: { actual: [{ clave: 'x', clics: 1, impresiones: 2, posicion: 3 }], anterior: [] }
  };
  const r = blogReport.armarReporte({ sc, adsense: { dias7: { ganancias: null, vistas: null }, dias28: { ganancias: null } }, hoy: HOY, env: {} });
  const t = blogReport.formatReporte(r);
  assert.match(t, /No hay oportunidades claras/);
  assert.match(t, /7 días sin dato y sin dato vistas/);
  assert.equal(blogReport.cambioPct(5, 0), null);
  assert.equal(blogReport.cambioPct(0, 0), 0);
  assert.ok(blogReport.esPrioridad('Cómo-llegar a Pandi', blogReport.prioridad({})));
  assert.match(blogReport.formatReporte({ ...r, totales: { ...r.totales, cambioClicsPct: -10, cambioImpresionesPct: null } }), /\(-10%\).*\(nuevo\)/);
});

// ---------- Agente y validación ----------

test('agente: toma la recomendación, la IA simulada redacta y queda UN borrador, sin publicar', async () => {
  const dir = tmp();
  const apis = apisFalsas();
  const r = await agente.correrAgente({ env: {}, hoy: HOY, dir, apis, redactar: blogIA.redactorSimulado });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.entrada.id, 'p1');
  assert.equal(r.borrador.id, 'b9');
  assert.match(r.codigo, /^DEMO-BLOG-/);
  const llamadas = apis.sesion.llamadas;
  assert.ok(!llamadas.some((l) => /publish|PATCH/.test(`${l.method} ${l.url}`)), 'el agente nunca publica');
  const draft = llamadas.find((l) => /isDraft=true/.test(l.url));
  assert.ok(draft.body.labels.includes('propuesta-actualizacion'));
  const texto = agente.formatAgente(r);
  assert.match(texto, /No está publicado/);
  assert.match(texto, /blogger\.com\/blog\/post\/edit\/8423672150327242355\/b9/);
  assert.equal(agente.registroBorradores(dir).leer()[0].entradaId, 'p1');

  // La semana siguiente no repite la misma entrada mientras su borrador siga pendiente.
  const otra = await agente.correrAgente({ env: {}, hoy: HOY, dir, apis: apisFalsas(), redactar: blogIA.redactorSimulado });
  assert.equal(otra.ok, false);
  assert.match(agente.formatAgente(otra), /No hay una entrada para actualizar/);
});

test('agente: si la IA inventa precios o cambia el WhatsApp, no guarda nada', async () => {
  const mala = async ({ entrada }) => ({ titulo: entrada.titulo, html: `${entrada.html}<p>En resumen: cuesta $25.000.</p><a href="https://wa.me/573001234567">x</a><script type="application/ld+json">{}</script>` });
  const apis = apisFalsas();
  const r = await agente.correrAgente({ env: {}, hoy: HOY, dir: tmp(), apis, redactar: mala });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /precios que no estaban.*\$25\.000/);
  assert.match(r.motivo, /WhatsApp distinto/);
  assert.ok(!apis.sesion.llamadas.some((l) => /isDraft/.test(l.url)));
  assert.equal((await agente.correrAgente({ env: {} })).ok, false);
});

test('validarPropuesta: revisa cada regla', () => {
  const original = { html: '<p>uno dos tres cuatro cinco seis siete ocho nueve diez</p>' };
  assert.deepEqual(agente.validarPropuesta(null, original), ['la IA no devolvió HTML']);
  const p = agente.validarPropuesta({ titulo: 'x'.repeat(80), html: '<!-- nota --><p>corto</p>' }, original);
  assert.ok(p.includes('título de más de 70 caracteres'));
  assert.ok(p.includes('quedó más corta que la original'));
  assert.ok(p.includes('falta el recuadro "En resumen"'));
  assert.ok(p.includes('trae comentarios HTML'));
  assert.ok(p.includes('faltan los datos estructurados'));
  const roto = agente.validarPropuesta({ titulo: '', html: `${original.html}<p>En resumen</p><script type="application/ld+json">{roto</script>` }, original);
  assert.deepEqual(roto, ['sin título', 'los datos estructurados no son JSON válido']);
  assert.equal(agente.codigoDemo({ titulo: 'Cómo llegar a Pandi desde Bogotá' }), 'DEMO-BLOG-PANDI');
  assert.equal(agente.codigoDemo({ titulo: '2026' }), 'DEMO-BLOG-TURISMO');
});

test('agente: arma un reporte nuevo si el último tiene más de 8 días, y usa el planificador si está prendido', async () => {
  const dir = tmp();
  blogReport.guardarReporte({ fecha: '2026-12-01', oportunidades: [] }, { dir });
  const apis = apisFalsas();
  apis.planificador = { ideas: async () => ({ ideas: [{ texto: 'salto de los micos', promedioMensual: 1000 }] }) };
  const r = await agente.correrAgente({ env: {}, hoy: HOY, dir, apis, redactar: blogIA.redactorSimulado });
  assert.equal(r.ok, true);
  assert.equal(r.palabras[0].promedioMensual, 1000);
  apis.planificador = { ideas: async () => { throw new Error('sin permiso'); } };
  const r2 = await agente.correrAgente({ env: {}, hoy: HOY, dir: tmp(), apis, redactar: blogIA.redactorSimulado });
  assert.deepEqual(r2.palabras, []);
  const sinCambios = agente.formatAgente({ ...r, propuesta: { titulo: 't', cambios: [], porConfirmar: ['precio'] } });
  assert.match(sinCambios, /sin detalle/);
  assert.match(sinCambios, /Por confirmar: precio/);
});

test('publicar: copia la propuesta sobre la original y la saca del registro; sin Google no hace nada', async () => {
  const dir = tmp();
  agente.registroBorradores(dir).agregar({ borradorId: 'b9', entradaId: 'p1' });
  const r = await agente.publicarBorrador({ borradorId: 'b9', env: {}, dir, apis: apisFalsas() });
  assert.deepEqual(r, { ok: true, url: ENTRADAS[0].url });
  assert.deepEqual(agente.registroBorradores(dir).leer(), []);
  assert.equal((await agente.publicarBorrador({ borradorId: 'b9', env: {} })).ok, false);
});

// ---------- IA ----------

test('IA: simulada por defecto; DeepSeek o Gemini solo con ALLOW_REAL_AI=1', async () => {
  assert.equal(blogIA.redactorPorDefecto({}), blogIA.redactorSimulado);
  assert.equal(blogIA.redactorPorDefecto({ ALLOW_REAL_AI: '1' }), blogIA.redactorSimulado);
  assert.notEqual(blogIA.redactorPorDefecto({ ALLOW_REAL_AI: '1', DEEPSEEK_API_KEY: 'k' }), blogIA.redactorSimulado);
  assert.notEqual(blogIA.redactorPorDefecto({ ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'k' }), blogIA.redactorSimulado);
  assert.equal(blogIA.mesAnio(HOY), 'diciembre de 2026');
  const sim = await blogIA.redactorSimulado({ entrada: { titulo: 'T <b>', html: '<p>x</p>' } });
  assert.doesNotThrow(() => JSON.parse(sim.html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]));
  assert.match(sim.html, /T &lt;b&gt;/);
});

test('IA: DeepSeek recibe las reglas (sin inventar datos, un solo WhatsApp) y se lee su JSON', async () => {
  let pedido = null;
  const f = async (url, opts) => { pedido = { url, body: JSON.parse(opts.body), headers: opts.headers }; return respuesta(200, { choices: [{ message: { content: '{"titulo":"T","html":"<p>h</p>"}' } }] }); };
  const redactar = blogIA.deepseekRedactor({ env: { DEEPSEEK_API_KEY: 'k', DEEPSEEK_BASE_URL: 'https://ia.test/v1/' }, fetchImpl: f });
  const r = await redactar({ entrada: { titulo: 'X', html: '<p>y</p>' }, consultas: [{ clave: 'como llegar' }], palabras: [{ texto: 'a' }], hoy: HOY, codigo: 'DEMO-BLOG-X' });
  assert.deepEqual(r, { titulo: 'T', html: '<p>h</p>', fuente: 'deepseek' });
  assert.equal(pedido.url, 'https://ia.test/v1/chat/completions');
  assert.equal(pedido.body.model, 'deepseek-chat');
  const prompt = pedido.body.messages[0].content;
  assert.match(prompt, /No agregues precios/);
  assert.match(prompt, /wa\.me\/573138777115/);
  assert.match(prompt, /Planificador de Google Ads/);
  const falla = blogIA.deepseekRedactor({ env: { DEEPSEEK_API_KEY: 'k' }, fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) });
  await assert.rejects(falla({ entrada: { titulo: 'X', html: '' }, consultas: [], hoy: HOY, codigo: 'c' }), /HTTP 500/);
  const vacia = blogIA.deepseekRedactor({ env: { DEEPSEEK_API_KEY: 'k' }, fetchImpl: async () => respuesta(200, {}) });
  assert.deepEqual(await vacia({ entrada: { titulo: 'X', html: '' }, consultas: [], hoy: HOY, codigo: 'c' }), { fuente: 'deepseek' });
});

test('IA: Gemini simulado', async () => {
  class GeminiFalso {
    getGenerativeModel() { return { generateContent: async () => ({ response: { text: () => '{"titulo":"G","html":"<p>g</p>"}' } }) }; }
  }
  const r = await blogIA.geminiRedactor({ env: { GEMINI_API_KEY: 'k' }, Gemini: GeminiFalso })({ entrada: { titulo: 'X', html: '' }, consultas: [], hoy: HOY, codigo: 'c' });
  assert.equal(r.fuente, 'gemini');
});

// ---------- Autorizar desde el PC ----------

test('autorizar: escribe la llave en el .env sin tocar lo demás y revisa el state', async () => {
  const dir = tmp();
  const envFile = path.join(dir, '.env');
  fs.writeFileSync(envFile, 'A=1\r\nGOOGLE_BLOG_REFRESH_TOKEN=viejo\r\nB=2\r\n\r\n');
  autorizar.escribirEnEnv(envFile, 'GOOGLE_BLOG_REFRESH_TOKEN', 'nuevo');
  assert.equal(fs.readFileSync(envFile, 'utf8'), 'A=1\nB=2\nGOOGLE_BLOG_REFRESH_TOKEN=nuevo\n');
  const nuevo = path.join(dir, 'otro.env');
  autorizar.escribirEnEnv(nuevo, 'K', 'v');
  assert.equal(fs.readFileSync(nuevo, 'utf8'), 'K=v\n');

  const base = { state: 's', redirectUri: 'http://127.0.0.1:8765/', env: ENV, envFile };
  const f = async () => respuesta(200, { refresh_token: 'rt2', scope: googleAuth.SCOPES.join(' ') });
  assert.deepEqual(await autorizar.manejarRegreso('/favicon.ico', { ...base, fetchImpl: f }), { listo: false });
  assert.match((await autorizar.manejarRegreso('/?error=access_denied', { ...base, fetchImpl: f })).texto, /access_denied/);
  assert.match((await autorizar.manejarRegreso('/?code=c&state=otro', { ...base, fetchImpl: f })).texto, /state distinto/);
  const ok = await autorizar.manejarRegreso('/?code=c&state=s', { ...base, fetchImpl: f });
  assert.equal(ok.ok, true);
  assert.doesNotMatch(ok.texto, /rt2/, 'la llave no se muestra');
  assert.match(fs.readFileSync(envFile, 'utf8'), /GOOGLE_BLOG_REFRESH_TOKEN=rt2/);
  const parcial = await autorizar.manejarRegreso('/?code=c&state=s', { ...base, fetchImpl: async () => respuesta(200, { refresh_token: 'r', scope: googleAuth.SCOPES[0] }) });
  assert.match(parcial.texto, /no diste estos permisos: adsense\.readonly, blogger, adwords/);
});

test('autorizar: revisa que el puerto esté libre y completa el viaje de ida y vuelta con Google falso', async () => {
  const net = require('node:net');
  const ocupado = net.createServer();
  await new Promise((r) => ocupado.listen(0, '127.0.0.1', r));
  const puertoOcupado = ocupado.address().port;
  assert.equal(await autorizar.puertoLibre(puertoOcupado), false);
  const r1 = await autorizar.main({ env: { ...ENV, BLOG_OAUTH_PUERTO: String(puertoOcupado) }, log: () => {} });
  assert.match(r1.texto, /ocupado/);
  await new Promise((r) => ocupado.close(r));

  const dir = tmp();
  const envFile = path.join(dir, '.env');
  const puerto = puertoOcupado;
  const f = async () => respuesta(200, { refresh_token: 'rt3', scope: googleAuth.SCOPES.join(' ') });
  const r2 = await autorizar.main({
    env: { ...ENV, BLOG_OAUTH_PUERTO: String(puerto) }, envFile, fetchImpl: f, log: () => {},
    abrir: async (enlace) => {
      const state = new URL(enlace).searchParams.get('state');
      await globalThis.fetch(`http://127.0.0.1:${puerto}/favicon.ico`);
      await globalThis.fetch(`http://127.0.0.1:${puerto}/?code=c&state=${state}`);
    }
  });
  assert.equal(r2.ok, true);
  assert.match(fs.readFileSync(envFile, 'utf8'), /rt3/);

  const r3 = await autorizar.main({ env: { ...ENV, BLOG_OAUTH_PUERTO: String(puerto) }, envFile, log: () => {}, abrir: () => {}, esperaMs: 50 });
  assert.match(r3.texto, /5 minutos/);

  const r4 = await autorizar.main({
    env: { ...ENV, BLOG_OAUTH_PUERTO: String(puerto) }, envFile, log: () => {}, fetchImpl: async () => respuesta(400, { error: 'invalid_grant' }),
    abrir: async (enlace) => { await globalThis.fetch(`http://127.0.0.1:${puerto}/?code=c&state=${new URL(enlace).searchParams.get('state')}`); }
  });
  assert.equal(r4.ok, false);
  assert.match(r4.texto, /invalid_grant/);
});

// ---------- Scripts ----------

test('scripts: reporte y agente avisan por Telegram; publicar pide el id', async () => {
  const enviados = [];
  const notifier = { broadcast: async (t) => { enviados.push(t); } };
  const log = console.log;
  console.log = () => {};
  try {
    const dir = tmp();
    await reporteCli.main(['--telegram'], { env: {}, hoy: HOY, dir, apis: apisFalsas(), notifier });
    await agenteCli.main(['--telegram'], { env: {}, hoy: HOY, dir, apis: apisFalsas(), redactar: blogIA.redactorSimulado, notifier });
    await reporteCli.main([], { env: {} });
    await agenteCli.main([], { env: {} });
  } finally {
    console.log = log;
  }
  assert.match(enviados[0], /Blog Ruta de Viaje Lion/);
  assert.match(enviados[1], /Dejé un borrador/);
  assert.match(await publicarCli.main([]), /Falta --borrador/);
  assert.match(await publicarCli.main(['--borrador', 'b9'], { env: {} }), /cliente OAuth/);
  const dir = tmp();
  assert.match(await publicarCli.main(['--borrador', 'b7'], { env: {}, dir, apis: apisFalsas() }), /Publicado: https:\/\/rutadeviajelion/);
});
