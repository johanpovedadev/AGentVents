const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const queue = require('../../services/publisher/queue');
const { publishQueued, publicUrl } = require('../../services/publisher/publishQueued');
const { publishToLinkedIn } = require('../../services/publisher/linkedinPublisher');
const { geminiModel } = require('../../services/aiModel');

function bandeja() {
  const d = queue.dirs(fs.mkdtempSync(path.join(os.tmpdir(), 'publicar-')));
  queue.ensure(d);
  return d;
}

test('el modelo de Gemini queda fijo en Flash-Lite (nada de "latest")', () => {
  assert.equal(geminiModel({}), 'gemini-3.1-flash-lite');
  assert.equal(geminiModel({ GEMINI_MODEL: 'gemini-2.5-flash' }), 'gemini-2.5-flash');
  for (const f of ['services/intentParser.js', 'services/followUpPlan.js', 'services/salesReportService.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8'), /flash-latest'/);
  }
});

test('la bandeja lista fotos y videos con su texto y sus redes', () => {
  const d = bandeja();
  fs.writeFileSync(path.join(d.pending, '01_caso_bri.jpg'), 'x');
  fs.writeFileSync(path.join(d.pending, '01_caso_bri.txt'), 'Así un estudio de pilates dejó de confirmar a mano');
  fs.writeFileSync(path.join(d.pending, '01_caso_bri.redes'), 'linkedin, instagram, twitter');
  fs.writeFileSync(path.join(d.pending, '02_reel.mp4'), 'v');
  const l = queue.list(d);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0].redes, ['linkedin', 'instagram']);
  assert.match(l[0].texto, /pilates/);
  assert.equal(l[1].tipo, 'video');
  assert.deepEqual(l[1].redes, ['instagram', 'facebook']);
});

test('nunca acepta rutas: no se puede pedir "../../.env"', () => {
  const d = bandeja();
  assert.equal(queue.get('../../.env', d), null);
  assert.equal(queue.safeName('../x.jpg'), null);
  assert.equal(queue.reject('../../x.jpg', d), false);
});

test('publica foto en Instagram, Facebook y LinkedIn y la pasa a publicados', async () => {
  const d = bandeja();
  fs.writeFileSync(path.join(d.pending, 'post.jpg'), 'img');
  fs.writeFileSync(path.join(d.pending, 'post.txt'), 'Texto del post');
  const llamadas = [];
  const deps = {
    env: { PUBLIC_MEDIA_BASE_URL: 'https://lion.example/media-x/' },
    metaPublisher: {
      publishToInstagram: async (a) => { llamadas.push(['ig', a]); return { success: true }; },
      publishFacebookMedia: async (a) => { llamadas.push(['fb', a]); return { success: true }; }
    },
    publishToLinkedIn: async (a) => { llamadas.push(['li', a]); return { success: true }; }
  };
  const r = await publishQueued('post.jpg', ['instagram', 'facebook', 'linkedin'], { d, deps });
  assert.equal(r.success, true);
  assert.equal(llamadas[0][1].imagenUrl, 'https://lion.example/media-x/post.jpg');
  assert.equal(llamadas[2][1].imagenPath, path.join(d.pending, 'post.jpg'));
  assert.equal(queue.list(d).length, 0);
  assert.equal(fs.readdirSync(d.done).length, 3, 'la foto, su texto y el .hecho con los ids de cada red');
});

test('si una red falla, la pieza se queda en la bandeja y dice qué falló', async () => {
  const d = bandeja();
  fs.writeFileSync(path.join(d.pending, 'v.mp4'), 'v');
  const deps = {
    env: {},
    metaPublisher: { publishInstagramReel: async () => ({ success: true }) },
    publishToLinkedIn: async () => ({ success: true })
  };
  const r = await publishQueued('v.mp4', ['instagram', 'linkedin'], { d, deps });
  assert.equal(r.success, false);
  assert.match(r.resultados.instagram.error, /PUBLIC_MEDIA_BASE_URL/);
  assert.match(r.resultados.linkedin.error, /Videos a LinkedIn/);
  assert.equal(queue.list(d).length, 1);
});

test('publicUrl arma la dirección pública sin dobles barras', () => {
  assert.equal(publicUrl('a b.jpg', { PUBLIC_MEDIA_BASE_URL: 'https://x/m/' }), 'https://x/m/a%20b.jpg');
  assert.equal(publicUrl('a.jpg', {}), null);
});

test('LinkedIn: sin conectar no intenta; con imagen la sube y publica', async () => {
  assert.match((await publishToLinkedIn({ texto: 'hola' }, {})).error, /Falta conectar LinkedIn/);
  const img = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'li-')), 'a.jpg');
  fs.writeFileSync(img, 'bytes');
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push([url, opts.method]);
    if (url.includes('initializeUpload')) return { ok: true, status: 200, json: async () => ({ value: { uploadUrl: 'https://upload/x', image: 'urn:li:image:1' } }) };
    if (url === 'https://upload/x') return { ok: true, status: 201 };
    return { ok: true, status: 201, json: async () => ({}), headers: { get: () => 'urn:li:share:9' } };
  };
  const r = await publishToLinkedIn({ texto: 'Caso real', imagenPath: img }, { LINKEDIN_ACCESS_TOKEN: 't', LINKEDIN_AUTHOR_URN: 'urn:li:person:abc' });
  assert.equal(r.success, true);
  assert.equal(r.data.id, 'urn:li:share:9');
  assert.deepEqual(calls.map((c) => c[1]), ['POST', 'PUT', 'POST']);
});

test('video del día: al publicarlo con ✅ registra los ids de Instagram y Facebook en social.video_job', async () => {
  const d = bandeja();
  fs.writeFileSync(path.join(d.pending, 'dia.mp4'), 'v');
  fs.writeFileSync(path.join(d.pending, 'dia.txt'), 'Texto');
  fs.writeFileSync(path.join(d.pending, 'dia.job'), '77');
  assert.equal(queue.list(d)[0].jobId, 77);
  let registrado;
  const deps = {
    env: { PUBLIC_MEDIA_BASE_URL: 'https://lion.example/m' },
    metaPublisher: {
      publishInstagramReel: async () => ({ success: true, data: { id: 'ig1' } }),
      publishFacebookMedia: async () => ({ success: true, data: { id: 9 } })
    },
    registrarPublicacion: async (x) => { registrado = x; }
  };
  const r = await publishQueued('dia.mp4', null, { d, deps });
  assert.equal(r.success, true);
  assert.deepEqual(registrado, { jobId: 77, igMediaId: 'ig1', fbPostId: '9', tiktokPublishId: null, youtubeVideoId: null });
  assert.ok(fs.readdirSync(d.done).some((f) => f.endsWith('dia.job')), 'el .job se mueve con el video');

  fs.writeFileSync(path.join(d.pending, 'otro.mp4'), 'v');
  fs.writeFileSync(path.join(d.pending, 'otro.job'), '78');
  const r2 = await publishQueued('otro.mp4', ['facebook'], { d, deps: { ...deps, metaPublisher: { publishFacebookMedia: async () => ({ success: true }) }, registrarPublicacion: async () => { throw new Error('sin base'); } } });
  assert.equal(r2.success, true);
  assert.match(r2.aviso, /no se pudo registrar para el analista: sin base/);
});
