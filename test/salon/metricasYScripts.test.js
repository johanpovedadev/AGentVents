const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { metricasReel, normalizar } = require('../../services/salon/metricas');
const queue = require('../../services/publisher/queue');
const { enviarABandeja } = require('../../services/video/bandeja');
const publicar = require('../../scripts/publicar');
const salonScript = require('../../scripts/salonPruebas');

test('normalizar: dato ausente = null, nunca 0; tiempo promedio en segundos', () => {
  assert.deepEqual(normalizar({ views: 120, reach: '80', saved: 3, ig_reels_avg_watch_time: 4250 }),
    { views: 120, reach: 80, saves: 3, shares: null, comments: null, likes: null, avgWatchS: 4.25, skipRate: null });
  assert.equal(normalizar().views, null);
});

test('metricasReel: pregunta por el id del reel; si el set completo falla usa uno mínimo; sin token o sin id, todo null', async () => {
  const urls = [];
  const get = async (url) => {
    urls.push(url);
    if (url.includes('likes')) throw new Error('métrica no soportada');
    return { data: [{ name: 'views', values: [{ value: 900 }] }, { name: 'reach', total_value: { value: 700 } }] };
  };
  const m = await metricasReel('179', { env: { IG_ACCESS_TOKEN: 'tok' }, get });
  assert.equal(m.views, 900);
  assert.equal(m.reach, 700);
  assert.match(urls[0], /\/179\/insights\?metric=views,reach,saved,shares,comments,likes,ig_reels_avg_watch_time,reels_skip_rate&access_token=tok$/);
  assert.match(urls[1], /metric=views,reach,saved,shares,comments,likes,ig_reels_avg_watch_time&/);
  assert.match(urls[2], /metric=views,reach&/);
  const conSalto = await metricasReel('180', { env: { IG_ACCESS_TOKEN: 'tok' }, get: async () => ({ data: [{ name: 'views', values: [{ value: 200 }] }, { name: 'reels_skip_rate', values: [{ value: 24.9 }] }] }) });
  assert.equal(conSalto.skipRate, 0.249, 'la tasa de salto llega en % y se guarda como fracción (ADR-072)');
  const caido = await metricasReel('179', { env: { FB_PAGE_ACCESS_TOKEN: 't' }, get: async () => { throw new Error('190'); } });
  assert.equal(caido.views, null);
  assert.equal(caido.error, '190');
  assert.match((await metricasReel('1', { env: {} })).error, /IG_ACCESS_TOKEN/);
  assert.match((await metricasReel(null, { env: { IG_ACCESS_TOKEN: 't' } })).error, /no tiene id/);
});

function bandejaConLote() {
  const d = queue.dirs(fs.mkdtempSync(path.join(os.tmpdir(), 'pub-lote-')));
  const src = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-src-'));
  for (const [n, estilo] of [[1, 'vector'], [2, 'chat']]) {
    const f = path.join(src, `salon-9-${n}-${estilo}-original.mp4`);
    fs.writeFileSync(f, 'v');
    enviarABandeja({ archivo: f, titular: 't', texto: 'x', jobId: 40 + n, redes: ['instagram'], prueba: 'MANUAL', lote: { experimento: 9, estilo, gancho: 'original', ronda: 'estilos' } }, { d });
  }
  const suelto = path.join(src, 'post.mp4');
  fs.writeFileSync(suelto, 'v');
  enviarABandeja({ archivo: suelto, titular: 't', texto: 'x', redes: ['instagram'] }, { d });
  return d;
}

test('bandeja: el .lote viaja con la pieza y la lista lo lee; un .lote dañado se ignora', () => {
  const d = bandejaConLote();
  const items = queue.list(d);
  assert.equal(items.filter((i) => i.lote).length, 2);
  assert.deepEqual(items.find((i) => i.lote).lote, { experimento: 9, estilo: 'vector', gancho: 'original', ronda: 'estilos' });
  fs.writeFileSync(path.join(d.pending, 'post.lote'), '{roto');
  assert.equal(queue.get('post.mp4', d).lote, null);
  fs.writeFileSync(path.join(d.pending, 'post.lote'), '{"experimento":0}');
  assert.equal(queue.get('post.mp4', d).lote, null);
  assert.equal(queue.marcarAprobado('../x.mp4', d), false);
  assert.equal(queue.marcarAprobado('noexiste.mp4', d), false);
});

test('scripts/publicar: el lote sale como una tarjeta; ✅ aprueba todo sin publicar; ❌ descarta todo; lo suelto como siempre', async () => {
  const d = bandejaConLote();
  const lista = await publicar.main(['lista'], { d });
  assert.equal(lista.pendientes.length, 2);
  assert.equal(lista.pendientes[0].tipo, 'lote');
  let publicados = 0;
  const publishQueued = async (archivo) => { publicados += 1; return { success: true, archivo }; };
  const ok = await publicar.main(['publicar', 'salon-9-2-chat-original.mp4'], { d, db: null, publishQueued });
  assert.equal(ok.ok, true);
  assert.equal(ok.lote, 9);
  assert.match(ok.mensaje, /Lote #9 aprobado: el salón sube las 2 versiones/);
  assert.equal(publicados, 0, 'aprobar un lote no publica en el momento');
  assert.ok(queue.list(d).filter((i) => i.lote).every((i) => i.aprobado));
  const suelto = await publicar.main(['publicar', 'post.mp4', 'instagram'], { d, db: null, publishQueued });
  assert.equal(suelto.ok, true);
  assert.equal(publicados, 1);
  const des = await publicar.main(['descartar', 'salon-9-1-vector-original.mp4'], { d, db: null });
  assert.match(des.mensaje, /Lote #9 descartado \(2 versiones\)/);
  assert.equal((await publicar.main(['descartar', 'post.mp4'], { d })).ok, true);
  assert.equal((await publicar.main(['borrar', 'x'], { d })).ok, false);
});

test('scripts/salonPruebas: la vuelta y "armar" con dependencias falsas; avisar solo cuando hay algo', async () => {
  const db = { query: async (sql) => (/estado = ANY/.test(sql) ? [{ id: 4, estado: 'publicado' }] : []), close: async () => {} };
  const deps = { db, requireProduct: async () => ({ success: true }), d: queue.dirs(fs.mkdtempSync(path.join(os.tmpdir(), 'salon-cli-'))) };
  const vuelta = await salonScript.main(['--tenant', '4'], { env: { SALON_AUTO: '0' }, deps });
  const lion = await salonScript.main([], { env: { SALON_AUTO: '0' }, deps, tenantPropio: async () => ({ success: true, id: '4' }) });
  assert.equal(lion.ok, true);
  const sinLion = await salonScript.main([], { env: {}, deps, tenantPropio: async () => ({ success: false, error: 'sin red' }) });
  assert.deepEqual([sinLion.ok, sinLion.texto], [false, '🧪 Salón de pruebas: sin red']);
  assert.deepEqual([vuelta.ok, vuelta.texto, vuelta.mosaico], [true, '', null]);
  const armar = await salonScript.main(['armar', '--tenant', '4', '--ronda', 'estilos'], { env: {}, deps });
  assert.match(armar.texto, /lote en curso \(#4, publicado\)/);
  const enviados = [];
  const broadcast = async (t) => enviados.push(t);
  await salonScript.avisar({ texto: '' }, { broadcast });
  assert.equal(enviados.length, 0);
  await salonScript.avisar({ texto: 'hola', mosaico: '/m.mp4' }, { broadcast, sendVideo: async () => ({ success: false, error: 'sin token' }) });
  assert.deepEqual(enviados, ['hola', '⚠️ La vista previa no llegó a Telegram: sin token']);
  await salonScript.avisar({ texto: 'otra', mosaico: '/m.mp4' }, { broadcast, sendVideo: async () => ({ success: true }) });
  assert.equal(enviados.length, 3);
  await salonScript.avisar({ texto: 'sin video' }, { broadcast });
  assert.equal(enviados.length, 4);
});
