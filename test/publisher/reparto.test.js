const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const queue = require('../../services/publisher/queue');
const { publishQueued, redesPorDefecto, musicaInstagram } = require('../../services/publisher/publishQueued');
const tiktok = require('../../services/publisher/tiktokPublisher');
const youtube = require('../../services/publisher/youtubePublisher');
const ffmpeg = require('../../services/video/ffmpeg');
const { enviarABandeja, redesDelDia } = require('../../services/video/bandeja');

function bandeja() {
  const d = queue.dirs(fs.mkdtempSync(path.join(os.tmpdir(), 'reparto-')));
  queue.ensure(d);
  return d;
}

function ok(body, extra = {}) {
  return { ok: true, status: 200, json: async () => body, ...extra };
}

function archivoDe(bytes) {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'v-')), 'v.mp4');
  fs.writeFileSync(f, Buffer.alloc(bytes, 1));
  return f;
}

// ---------- TikTok ----------

test('tiktok: modos, motivo y cómo parte el archivo', () => {
  assert.equal(tiktok.mode({}), 'apagado');
  assert.match(tiktok.disabledReason({}), /tiktokAutorizar/);
  assert.equal(tiktok.mode({ TIKTOK_PUBLICAR: ' Simulado ' }), 'simulado');
  assert.equal(tiktok.mode({ TIKTOK_ACCESS_TOKEN: 't' }), 'api');
  assert.equal(tiktok.mode({ TIKTOK_REFRESH_TOKEN: 'r', TIKTOK_CLIENT_KEY: 'k' }), 'apagado', 'sin el secreto no sirve el refresh');
  assert.equal(tiktok.mode({ TIKTOK_REFRESH_TOKEN: 'r', TIKTOK_CLIENT_KEY: 'k', TIKTOK_CLIENT_SECRET: 's' }), 'api');
  assert.equal(tiktok.disabledReason({ TIKTOK_ACCESS_TOKEN: 't' }), null);
  assert.deepEqual(tiktok.pedazos(3 * 1024 * 1024), { chunkSize: 3 * 1024 * 1024, total: 1 }, 'menos de 5 MB va entero');
  assert.deepEqual(tiktok.pedazos(tiktok.UN_PEDAZO_MAX), { chunkSize: tiktok.UN_PEDAZO_MAX, total: 1 });
  assert.deepEqual(tiktok.pedazos(tiktok.UN_PEDAZO_MAX + 5), { chunkSize: tiktok.PEDAZO, total: 6 }, 'el sobrante va en el último');
  assert.throws(() => tiktok.pedazos(0), /vacío/);
});

test('tiktok: renueva el token, abre la subida, manda el archivo con Content-Range y lo deja en tu bandeja', async () => {
  const archivo = archivoDe(1000);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.endsWith('/v2/oauth/token/')) return ok({ access_token: 'nuevo' });
    if (url.endsWith('/inbox/video/init/')) return ok({ data: { publish_id: 'pub1', upload_url: 'https://up/1' }, error: { code: 'ok' } });
    if (url === 'https://up/1') return { ok: true, status: 201 };
    return ok({ data: { status: 'SEND_TO_USER_INBOX' }, error: { code: 'ok' } });
  };
  const env = { TIKTOK_REFRESH_TOKEN: 'r', TIKTOK_CLIENT_KEY: 'k', TIKTOK_CLIENT_SECRET: 's' };
  const r = await tiktok.subirBorrador({ archivo }, { env, fetchImpl });
  assert.deepEqual(r, { success: true, data: { id: 'pub1', publishId: 'pub1', estado: 'SEND_TO_USER_INBOX' } });
  assert.equal(calls[0].opts.body.get('grant_type'), 'refresh_token');
  const init = calls[1];
  assert.equal(init.opts.headers.Authorization, 'Bearer nuevo');
  assert.deepEqual(JSON.parse(init.opts.body).source_info, { source: 'FILE_UPLOAD', video_size: 1000, chunk_size: 1000, total_chunk_count: 1 });
  assert.equal(calls[2].opts.method, 'PUT');
  assert.equal(calls[2].opts.headers['Content-Range'], 'bytes 0-999/1000');
  assert.equal(calls[2].opts.body.length, 1000);
  assert.deepEqual(JSON.parse(calls[3].opts.body), { publish_id: 'pub1' });
  assert.ok(!calls.some((c) => /direct|video\/init\/$/.test(c.url) && !/inbox/.test(c.url)), 'nunca publica directo');
});

test('tiktok: archivo grande en varios pedazos, el último con el sobrante', async () => {
  const tam = tiktok.UN_PEDAZO_MAX + 123;
  const fsFake = { statSync: () => ({ size: tam }), readFileSync: () => Buffer.alloc(tam) };
  const rangos = [];
  const fetchImpl = async (url, opts) => {
    if (url.endsWith('/init/')) return ok({ data: { publish_id: 'p', upload_url: 'https://up' } });
    if (url === 'https://up') { rangos.push(opts.headers['Content-Range']); return { ok: true, status: 206 }; }
    return ok({ data: {} });
  };
  const r = await tiktok.subirBorrador({ archivo: 'x.mp4' }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl, fs: fsFake });
  assert.equal(r.success, true);
  assert.equal(r.data.estado, 'PROCESSING_UPLOAD');
  assert.equal(rangos.length, 6);
  assert.equal(rangos[5], `bytes ${5 * tiktok.PEDAZO}-${tam - 1}/${tam}`);
});

test('tiktok: errores claros (sin archivo, apagado, simulado, 5 borradores, pedazo, falla, token)', async () => {
  const archivo = archivoDe(10);
  assert.match((await tiktok.subirBorrador({})).error, /Falta el archivo/);
  assert.match((await tiktok.subirBorrador({ archivo }, { env: {} })).error, /no está conectado/);
  const sim = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_PUBLICAR: 'simulado' }, fetchImpl: async () => { throw new Error('no debía'); } });
  assert.equal(sim.data.simulado, true);
  const spam = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: { code: 'spam_risk_too_many_pending_share', message: 'x' } }) }) });
  assert.match(spam.error, /ya hay 5 borradores sin publicar/);
  const sinJson = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) });
  assert.match(sinJson.error, /HTTP 500: sin detalle/);
  const sinUrl = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async () => ok({ data: {} }) });
  assert.match(sinUrl.error, /no devolvió dónde subir/);
  const pedazo = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async (u) => (u.endsWith('/init/') ? ok({ data: { publish_id: 'p', upload_url: 'https://up' } }) : { ok: false, status: 400 }) });
  assert.match(pedazo.error, /no recibió el pedazo 1 de 1/);
  const fallo = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async (u) => (u.endsWith('/init/') ? ok({ data: { publish_id: 'p', upload_url: 'https://up' } }) : u === 'https://up' ? { ok: true } : ok({ data: { status: 'FAILED', fail_reason: 'file_format_check_failed' } })) });
  assert.match(fallo.error, /file_format_check_failed/);
  const falloSin = await tiktok.subirBorrador({ archivo }, { env: { TIKTOK_ACCESS_TOKEN: 't' }, fetchImpl: async (u) => (u.endsWith('/init/') ? ok({ data: { publish_id: 'p', upload_url: 'https://up' } }) : u === 'https://up' ? { ok: true } : ok({ data: { status: 'FAILED' } })) });
  assert.match(falloSin.error, /sin motivo/);
  const env = { TIKTOK_REFRESH_TOKEN: 'r', TIKTOK_CLIENT_KEY: 'k', TIKTOK_CLIENT_SECRET: 's' };
  await assert.rejects(tiktok.tokenDeAcceso({ env, fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: 'invalid_grant', error_description: 'vencido' }) }) }), /vencido/);
  await assert.rejects(tiktok.tokenDeAcceso({ env, fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: 'invalid_grant' }) }) }), /invalid_grant/);
  await assert.rejects(tiktok.tokenDeAcceso({ env, fetchImpl: async () => ({ ok: false, status: 502, json: async () => { throw new Error('x'); } }) }), /HTTP 502/);
  await assert.rejects(tiktok.tokenDeAcceso({ env: {} }), /no está conectado/);
});

test('tiktok: enlace de autorización con video.upload y canje del código', async () => {
  assert.throws(() => tiktok.urlAutorizacion({ env: {}, state: 's' }), /TIKTOK_CLIENT_KEY/);
  const url = new URL(tiktok.urlAutorizacion({ env: { TIKTOK_CLIENT_KEY: 'ck', TIKTOK_REDIRECT_URI: 'https://mi.sitio/tiktok' }, state: 'abc' }));
  assert.equal(url.origin + url.pathname, 'https://www.tiktok.com/v2/auth/authorize/');
  assert.equal(url.searchParams.get('scope'), 'video.upload');
  assert.equal(url.searchParams.get('state'), 'abc');
  let body;
  const t = await tiktok.canjearCodigo('cod', { env: { TIKTOK_CLIENT_KEY: 'ck' }, fetchImpl: async (u, o) => { body = o.body; return ok({ refresh_token: 'rt', scope: 'video.upload', open_id: 'o' }); } });
  assert.deepEqual(t, { refreshToken: 'rt', scope: 'video.upload', openId: 'o' });
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.get('client_secret'), '');
  const t2 = await tiktok.canjearCodigo('cod', { env: {}, fetchImpl: async () => ok({ refresh_token: 'rt' }) });
  assert.deepEqual([t2.scope, t2.openId], [null, null]);
  await assert.rejects(tiktok.canjearCodigo(undefined, { env: {}, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error_description: 'code expirado' }) }) }), /code expirado/);
  await assert.rejects(tiktok.canjearCodigo('c', { env: {}, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid' }) }) }), /invalid/);
  await assert.rejects(tiktok.canjearCodigo('c', { env: {}, fetchImpl: async () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }) }), /HTTP 500/);
});

test('scripts/tiktokAutorizar: paso 1 imprime el enlace con state; paso 2 imprime el refresh token', async () => {
  const { main } = require('../../scripts/tiktokAutorizar');
  const env = { TIKTOK_CLIENT_KEY: 'ck', TIKTOK_REDIRECT_URI: 'https://mi.sitio/tiktok' };
  const paso1 = await main([], { env });
  assert.match(paso1, /https:\/\/www\.tiktok\.com\/v2\/auth\/authorize\/\?/);
  const state = paso1.match(/state=([0-9a-f]{24})/)[1];
  assert.match(paso1, new RegExp(`diga state=${state}`));
  const paso2 = await main(['--code', 'xyz'], { env, fetchImpl: async () => ok({ refresh_token: 'RT', scope: 'video.upload' }) });
  assert.match(paso2, /TIKTOK_REFRESH_TOKEN=RT/);
  const sinScope = await main(['--code', 'xyz'], { env, fetchImpl: async () => ok({ refresh_token: 'RT' }) });
  assert.match(sinScope, /sin dato/);
});

// ---------- YouTube ----------

test('youtube: modos, título con #Shorts y tope de 100', () => {
  assert.equal(youtube.mode({}), 'apagado');
  assert.match(youtube.disabledReason({}), /YOUTUBE_REFRESH_TOKEN/);
  assert.equal(youtube.mode({ YOUTUBE_PUBLICAR: 'simulado' }), 'simulado');
  const env = { YOUTUBE_CLIENT_ID: 'i', YOUTUBE_CLIENT_SECRET: 's', YOUTUBE_REFRESH_TOKEN: 'r' };
  assert.equal(youtube.mode(env), 'api');
  assert.equal(youtube.disabledReason(env), null);
  assert.equal(youtube.tituloShort('¿Cuántas citas pierdes?'), '¿Cuántas citas pierdes? #Shorts');
  assert.equal(youtube.tituloShort('Ya tiene #shorts'), 'Ya tiene #shorts');
  assert.equal(youtube.tituloShort(null, 'Primera línea\nresto'), 'Primera línea #Shorts');
  assert.equal(youtube.tituloShort('', ''), 'Video #Shorts');
  const largo = youtube.tituloShort('palabra '.repeat(30));
  assert.ok(largo.length <= 100);
  assert.match(largo, /#Shorts$/);
  assert.equal(youtube.tituloShort('<b>hola</b>'), 'bhola/b #Shorts');
});

test('youtube: sube privado por defecto con subida reanudable', async () => {
  const archivo = archivoDe(50);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes('oauth2')) return ok({ access_token: 'at' });
    if (url.includes('uploadType=resumable')) return ok({}, { headers: { get: (h) => (h === 'location' ? 'https://up/yt' : null) } });
    return ok({ id: 'vid1' });
  };
  const env = { YOUTUBE_CLIENT_ID: 'i', YOUTUBE_CLIENT_SECRET: 's', YOUTUBE_REFRESH_TOKEN: 'r' };
  const r = await youtube.subirShort({ archivo, texto: 'Titular\n\nTexto' }, { env, fetchImpl });
  assert.deepEqual(r, { success: true, data: { id: 'vid1', privacidad: 'private', url: 'https://www.youtube.com/shorts/vid1' } });
  const meta = JSON.parse(calls[1].opts.body);
  assert.equal(meta.status.privacyStatus, 'private');
  assert.equal(meta.status.selfDeclaredMadeForKids, false);
  assert.equal(meta.snippet.title, 'Titular #Shorts');
  assert.equal(calls[1].opts.headers['X-Upload-Content-Length'], '50');
  assert.equal(calls[2].url, 'https://up/yt');
  assert.equal(calls[2].opts.method, 'PUT');
  const pub = await youtube.subirShort({ archivo, titular: 'T', privacidad: 'PUBLIC' }, { env, fetchImpl });
  assert.equal(pub.data.privacidad, 'public');
});

test('youtube: errores claros', async () => {
  const archivo = archivoDe(5);
  const env = { YOUTUBE_CLIENT_ID: 'i', YOUTUBE_CLIENT_SECRET: 's', YOUTUBE_REFRESH_TOKEN: 'r' };
  assert.match((await youtube.subirShort({})).error, /Falta el archivo/);
  assert.match((await youtube.subirShort({ archivo, privacidad: 'amigos' }, { env })).error, /Privacidad de YouTube desconocida/);
  assert.equal((await youtube.subirShort({ archivo }, { env: { YOUTUBE_PUBLICAR: 'simulado', YOUTUBE_PRIVACIDAD: 'unlisted' } })).data.privacidad, 'unlisted');
  assert.match((await youtube.subirShort({ archivo }, { env: {} })).error, /no está conectado/);
  const tok = await youtube.subirShort({ archivo }, { env, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant', error_description: 'Token has been expired' }) }) });
  assert.match(tok.error, /Token has been expired/);
  const tok2 = await youtube.subirShort({ archivo }, { env, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) }) });
  assert.match(tok2.error, /invalid_grant/);
  const tok3 = await youtube.subirShort({ archivo }, { env, fetchImpl: async () => ({ ok: false, status: 503, json: async () => { throw new Error('x'); } }) });
  assert.match(tok3.error, /HTTP 503/);
  const conToken = (resto) => async (url, o) => (url.includes('oauth2') ? ok({ access_token: 'a' }) : resto(url, o));
  const sinLoc = await youtube.subirShort({ archivo }, { env, fetchImpl: conToken(async () => ({ ok: false, status: 403, headers: { get: () => null }, json: async () => ({ error: { message: 'quotaExceeded' } }) })) });
  assert.match(sinLoc.error, /no abrió la subida \(HTTP 403\): quotaExceeded/);
  const sinLoc2 = await youtube.subirShort({ archivo }, { env, fetchImpl: conToken(async () => ({ ok: true, status: 200, json: async () => { throw new Error('x'); } })) });
  assert.match(sinLoc2.error, /sin detalle/);
  const put = await youtube.subirShort({ archivo }, { env, fetchImpl: conToken(async (u) => (u.includes('resumable') ? ok({}, { headers: { get: () => 'https://up' } }) : { ok: false, status: 500, json: async () => ({ error: { message: 'backend' } }) })) });
  assert.match(put.error, /no terminó la subida \(HTTP 500\): backend/);
  const put2 = await youtube.subirShort({ archivo }, { env, fetchImpl: conToken(async (u) => (u.includes('resumable') ? ok({}, { headers: { get: () => 'https://up' } }) : { ok: true, status: 200, json: async () => { throw new Error('x'); } })) });
  assert.match(put2.error, /sin detalle/);
});

// ---------- Instagram: reel de prueba y música ----------

function freshMeta() {
  delete require.cache[require.resolve('../../services/metaPublisher')];
  return require('../../services/metaPublisher');
}

test('instagram: reel de prueba con trial_params y música con audio_configuration', async () => {
  process.env.IG_BUSINESS_ACCOUNT_ID = '17'; process.env.FB_PAGE_ACCESS_TOKEN = 'tk';
  const m = freshMeta();
  let body;
  global.fetch = async (url, opts = {}) => {
    if (url.endsWith('/17/media')) { body = opts.body; return ok({ id: 'c1' }); }
    if (url.includes('status_code')) return ok({ status_code: 'FINISHED' });
    return ok({ id: 'p1' });
  };
  const esperar = { tries: 1, delayMs: 0, sleep: async () => {} };
  const r = await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', texto: 't', esperar, prueba: 'MANUAL', audioId: 99, volumenMusica: 20, volumenVideo: 100 });
  assert.deepEqual(r, { success: true, data: { id: 'p1', prueba: 'MANUAL' } });
  assert.deepEqual(JSON.parse(body.get('trial_params')), { graduation_strategy: 'MANUAL' });
  assert.equal(body.get('share_to_feed'), null, 'un reel de prueba no va al feed de tus seguidores');
  assert.deepEqual(JSON.parse(body.get('audio_configuration')), { audio_id: '99', audio_volume: 20, video_volume: 100 });
  await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', esperar, audioId: 'a' });
  assert.deepEqual(JSON.parse(body.get('audio_configuration')), { audio_id: 'a' });
  assert.equal(body.get('share_to_feed'), 'true');
  const mala = await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', prueba: 'SIEMPRE' });
  assert.match(mala.error, /MANUAL o SS_PERFORMANCE/);
  global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'trial no disponible' } }) });
  const falla = await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', prueba: 'SS_PERFORMANCE' });
  assert.match(falla.error, /crear reel de prueba\) respondió 400: trial no disponible/);
});

test('instagram: buscar música de la biblioteca para apps', async () => {
  process.env.IG_BUSINESS_ACCOUNT_ID = '17'; process.env.FB_PAGE_ACCESS_TOKEN = 'tk';
  const m = freshMeta();
  let pedida;
  global.fetch = async (url) => { pedida = url; return ok({ data: [{ id: 5, title: 'Canción', display_artist: 'Artista' }, { id: 6 }] }); };
  const r = await m.buscarAudio({ texto: 'reggaeton suave' });
  assert.deepEqual(r.data, [{ id: '5', titulo: 'Canción', artista: 'Artista' }, { id: '6', titulo: null, artista: null }]);
  assert.match(pedida, /\/ig_audio\?audio_type=music&user_id=17/);
  assert.match(pedida, /search_query=reggaeton\+suave/);
  global.fetch = async (url) => { pedida = url; return ok({}); };
  assert.deepEqual((await m.buscarAudio()).data, []);
  assert.doesNotMatch(pedida, /search_query/, 'sin texto trae la música en tendencia');
  global.fetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
  assert.match((await m.buscarAudio({ texto: 'x' })).error, /403: error desconocido/);
  delete process.env.IG_BUSINESS_ACCOUNT_ID;
  assert.match((await m.buscarAudio({})).error, /IG_BUSINESS_ACCOUNT_ID/);
});

// ---------- FFmpeg ----------

test('ffmpeg: música bajita para YouTube sin recodificar el video, y versión de prueba con otro gancho', () => {
  const a = ffmpeg.buildMusicArgs({ video: 'v.mp4', musica: 'm.mp3', salida: 'o.mp4', volumen: 5 });
  assert.ok(a.includes('-stream_loop'));
  assert.match(a[a.indexOf('-filter_complex') + 1], /\[1:a\]volume=1\[m\];\[0:a\]\[m\]amix=inputs=2:duration=first/);
  assert.equal(a[a.indexOf('-c:v') + 1], 'copy');
  assert.match(ffmpeg.buildMusicArgs({ video: 'v', musica: 'm', salida: 'o' }).join(' '), /volume=0\.15/);
  assert.match(ffmpeg.buildMusicArgs({ video: 'v', musica: 'm', salida: 'o', volumen: 0 }).join(' '), /volume=0\.15/);
  assert.throws(() => ffmpeg.buildMusicArgs({ video: 'v' }), /faltan/);
  const g = ffmpeg.buildGanchoArgs({ video: 'v.mp4', ganchoSrtPath: 'C:\\x\\g.srt', salida: 'o.mp4' });
  const f = g[g.indexOf('-filter_complex') + 1];
  assert.match(f, /drawbox=x=0:y=0:w=iw:h=640:color=black@1:t=fill:enable='between\(t,0,3\)'/);
  assert.match(f, /subtitles='C\\:\/x\/g\.srt'/);
  assert.equal(g[g.indexOf('-c:a') + 1], 'copy');
  assert.match(ffmpeg.buildGanchoArgs({ video: 'v', ganchoSrtPath: 's', salida: 'o', segundos: 2 }).join(' '), /between\(t,0,2\)/);
  assert.match(ffmpeg.buildGanchoArgs({ video: 'v', ganchoSrtPath: 's', salida: 'o', segundos: -1 }).join(' '), /between\(t,0,3\)/);
  assert.throws(() => ffmpeg.buildGanchoArgs({}), /faltan/);
});

// ---------- Reparto desde la bandeja ----------

function pieza(d, nombre = 'dia.mp4', extra = {}) {
  fs.writeFileSync(path.join(d.pending, nombre), 'video');
  fs.writeFileSync(path.join(d.pending, nombre.replace('.mp4', '.txt')), 'Titular\n\nTexto');
  for (const [ext, valor] of Object.entries(extra)) fs.writeFileSync(path.join(d.pending, nombre.replace('.mp4', `.${ext}`)), valor);
}

test('reparto: el MISMO archivo va a TikTok (borrador), Instagram, YouTube y Facebook, y registra cada id', async () => {
  const d = bandeja();
  pieza(d, 'dia.mp4', { job: '7', redes: 'tiktok,instagram,youtube,facebook' });
  const usados = {};
  let registrado;
  const deps = {
    env: { PUBLIC_MEDIA_BASE_URL: 'https://lion/m', YOUTUBE_PUBLICAR: 'simulado' },
    tiktokPublisher: { subirBorrador: async ({ archivo }) => { usados.tiktok = archivo; return { success: true, data: { id: 'tt1' } }; } },
    youtubePublisher: { disabledReason: () => null, subirShort: async ({ archivo, texto }) => { usados.youtube = archivo; usados.texto = texto; return { success: true, data: { id: 'yt1' } }; } },
    metaPublisher: {
      publishInstagramReel: async (o) => { usados.instagram = o; return { success: true, data: { id: 'ig1' } }; },
      publishFacebookMedia: async () => ({ success: true, data: { id: 'fb1' } })
    },
    registrarPublicacion: async (x) => { registrado = x; }
  };
  const r = await publishQueued('dia.mp4', null, { d, deps });
  assert.equal(r.success, true);
  assert.equal(usados.tiktok, path.join(d.pending, 'dia.mp4'));
  assert.equal(usados.youtube, usados.tiktok, 'YouTube recibe el maestro, no un video bajado de TikTok');
  assert.equal(usados.texto, 'Titular\n\nTexto');
  assert.equal(usados.instagram.videoUrl, 'https://lion/m/dia.mp4');
  assert.equal(usados.instagram.prueba, undefined);
  assert.deepEqual(registrado, { jobId: 7, igMediaId: 'ig1', fbPostId: 'fb1', tiktokPublishId: 'tt1', youtubeVideoId: 'yt1' });
  const hecho = fs.readdirSync(d.done).find((f) => f.endsWith('dia.hecho'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d.done, hecho), 'utf8')), { tiktok: 'tt1', instagram: 'ig1', youtube: 'yt1', facebook: 'fb1' });
});

test('reparto: si una red falla, el reintento NO vuelve a publicar en las que ya salió', async () => {
  const d = bandeja();
  pieza(d);
  let tiktokVeces = 0;
  let igFalla = true;
  const deps = {
    env: { PUBLIC_MEDIA_BASE_URL: 'https://lion/m' },
    tiktokPublisher: { subirBorrador: async () => { tiktokVeces += 1; return { success: true, data: { id: 'tt1' } }; } },
    metaPublisher: { publishInstagramReel: async () => (igFalla ? { success: false, error: 'token' } : { success: true, data: { id: 'ig1' } }) }
  };
  const r1 = await publishQueued('dia.mp4', ['tiktok', 'instagram'], { d, deps });
  assert.equal(r1.success, false);
  assert.equal(queue.get('dia.mp4', d).hecho.tiktok, 'tt1');
  igFalla = false;
  const r2 = await publishQueued('dia.mp4', ['tiktok', 'instagram'], { d, deps });
  assert.equal(r2.success, true);
  assert.equal(tiktokVeces, 1);
  assert.deepEqual(r2.yaEstaban, ['tiktok']);
  assert.equal(r2.resultados.tiktok.data.id, 'tt1');
});

test('reparto: reel de prueba, música de Instagram, música bajita en YouTube y casos que no van', async () => {
  const d = bandeja();
  pieza(d, 'p.mp4', { prueba: 'ss_performance' });
  assert.equal(queue.get('p.mp4', d).prueba, 'SS_PERFORMANCE');
  let reel;
  let mezcla;
  let subido;
  const deps = {
    env: { PUBLIC_MEDIA_BASE_URL: 'https://lion/m', IG_AUDIO_BUSCAR: 'suave', YOUTUBE_MUSICA: '/musica/libre.mp3' },
    metaPublisher: {
      buscarAudio: async () => ({ success: true, data: [{ id: 'au1' }] }),
      publishInstagramReel: async (o) => { reel = o; return { success: true, data: { id: 'ig' } }; }
    },
    youtubePublisher: { disabledReason: () => null, subirShort: async ({ archivo }) => { subido = archivo; return { success: true, data: { id: 'y' } }; } },
    run: async (args) => { mezcla = args; }
  };
  const r = await publishQueued('p.mp4', ['instagram', 'youtube'], { d, deps });
  assert.equal(r.success, true);
  assert.equal(reel.prueba, 'SS_PERFORMANCE');
  assert.deepEqual([reel.audioId, reel.volumenMusica, reel.volumenVideo], ['au1', 20, 100]);
  assert.ok(mezcla.includes('/musica/libre.mp3'));
  assert.equal(path.basename(subido), 'p.mp4');
  assert.notEqual(subido, path.join(d.pending, 'p.mp4'), 'sube la copia con música');
  assert.equal(fs.existsSync(path.dirname(subido)), false, 'la copia temporal se borra');

  pieza(d, 'q.mp4');
  const fallaMezcla = await publishQueued('q.mp4', ['youtube'], { d, deps: { ...deps, run: async () => { throw new Error('sin ffmpeg'); } } });
  assert.match(fallaMezcla.resultados.youtube.error, /No pude mezclar la música para YouTube: sin ffmpeg/);
  const apagado = await publishQueued('q.mp4', ['youtube'], { d, deps: { env: {} } });
  assert.match(apagado.resultados.youtube.error, /YouTube no está conectado/);
  const sinUrl = await publishQueued('q.mp4', ['instagram'], { d, deps: { env: {} } });
  assert.match(sinUrl.resultados.instagram.error, /PUBLIC_MEDIA_BASE_URL/);

  fs.writeFileSync(path.join(d.pending, 'foto.jpg'), 'x');
  const foto = await publishQueued('foto.jpg', ['tiktok', 'youtube', 'instagram'], { d, deps: { env: { PUBLIC_MEDIA_BASE_URL: 'https://lion/m' }, metaPublisher: { publishToInstagram: async () => ({ success: true, data: { id: 'f' } }) } } });
  assert.match(foto.resultados.tiktok.error, /solo van videos/);
  assert.match(foto.resultados.youtube.error, /solo van videos/);
  assert.equal(foto.resultados.instagram.success, true);
  assert.match((await publishQueued('foto.jpg', ['myspace'], { d })).error, /Ninguna red válida \(tiktok, instagram, youtube, facebook, linkedin, whatsapp\)/);
});

test('musicaInstagram: id fijo, búsqueda sin resultados o con error (avisa y sigue), y sin nada', async () => {
  assert.deepEqual((await musicaInstagram({}, { IG_AUDIO_ID: '1', IG_AUDIO_VOLUMEN: '35' })).opciones, { audioId: '1', volumenMusica: 35, volumenVideo: 100 });
  assert.deepEqual(await musicaInstagram({}, {}), { opciones: {}, aviso: null });
  assert.deepEqual(await musicaInstagram({}, { IG_AUDIO_BUSCAR: 'x' }), { opciones: {}, aviso: null }, 'sin función de búsqueda no hace nada');
  const vacia = await musicaInstagram({ buscarAudio: async () => ({ success: true, data: [] }) }, { IG_AUDIO_BUSCAR: 'zzz' });
  assert.match(vacia.aviso, /no encontré "zzz"/);
  const error = await musicaInstagram({ buscarAudio: async () => ({ success: false, error: 'sin permiso' }) }, { IG_AUDIO_BUSCAR: 'x' });
  assert.match(error.aviso, /sin permiso/);
  const d = bandeja();
  pieza(d);
  const r = await publishQueued('dia.mp4', ['instagram'], { d, deps: { env: { PUBLIC_MEDIA_BASE_URL: 'https://m', IG_AUDIO_BUSCAR: 'x' }, metaPublisher: { buscarAudio: async () => ({ success: true, data: [] }), publishInstagramReel: async () => ({ success: true, data: { id: 'i' } }) } } });
  assert.match(r.resultados.instagram.aviso, /Instagram salió sin música/);
});

test('redes por defecto y bandeja: TikTok y YouTube solo si están conectados; la bandeja guarda el .prueba', () => {
  assert.deepEqual(redesPorDefecto({}), ['instagram', 'facebook']);
  const llavesDeComentarios = { YOUTUBE_CLIENT_ID: 'i', YOUTUBE_CLIENT_SECRET: 's', YOUTUBE_REFRESH_TOKEN: 'r' };
  assert.deepEqual(redesPorDefecto(llavesDeComentarios), ['instagram', 'facebook'], 'tener llaves de YouTube no basta para subir');
  assert.deepEqual(redesPorDefecto({ ...llavesDeComentarios, YOUTUBE_SUBIR: '1' }), ['instagram', 'youtube', 'facebook']);
  assert.deepEqual(redesPorDefecto({ YOUTUBE_SUBIR: '1' }), ['instagram', 'facebook'], 'prendido pero sin llaves, no');
  const todo = { TIKTOK_ACCESS_TOKEN: 't', YOUTUBE_PUBLICAR: 'simulado' };
  assert.deepEqual(redesPorDefecto(todo), ['tiktok', 'instagram', 'youtube', 'facebook']);
  assert.deepEqual(redesDelDia(todo), ['tiktok', 'instagram', 'youtube', 'facebook']);
  const d = bandeja();
  const video = archivoDe(3);
  enviarABandeja({ archivo: video, titular: 'T', texto: 'x' }, { d, env: todo });
  assert.deepEqual(queue.get('v.mp4', d).redes, ['tiktok', 'instagram', 'youtube', 'facebook']);
  const otro = path.join(path.dirname(video), 'w.mp4');
  fs.writeFileSync(otro, 'x');
  enviarABandeja({ archivo: otro, titular: 'T', texto: 'x', redes: ['instagram'], prueba: 'MANUAL' }, { d });
  assert.equal(queue.get('w.mp4', d).prueba, 'MANUAL');
  assert.throws(() => enviarABandeja({ archivo: otro, titular: 'T', texto: 'x', prueba: 'YA' }, { d }), /MANUAL o SS_PERFORMANCE/);
  fs.writeFileSync(path.join(d.pending, 'w.hecho'), 'no es json');
  assert.deepEqual(queue.get('w.mp4', d).hecho, {});
  fs.writeFileSync(path.join(d.pending, 'w.hecho'), '[1]');
  assert.deepEqual(queue.get('w.mp4', d).hecho, {});
  queue.marcarRedHecha('../w.mp4', 'instagram', 'x', d);
  queue.marcarRedHecha('w.mp4', 'facebook', null, d);
  assert.deepEqual(queue.get('w.mp4', d).hecho, { facebook: true });
});

test('reparto: la graduación pedida (ADR-070) solo cambia un reel que ya es de prueba', async () => {
  const d = bandeja();
  pieza(d, 'a.mp4', { prueba: 'MANUAL' });
  pieza(d, 'b.mp4');
  pieza(d, 'c.mp4', { prueba: 'MANUAL' });
  const vistos = {};
  const deps = { env: { PUBLIC_MEDIA_BASE_URL: 'https://lion/m' }, metaPublisher: { publishInstagramReel: async (o) => { vistos[o.videoUrl.split('/').pop()] = o.prueba; return { success: true, data: { id: 'ig' } }; } } };
  await publishQueued('a.mp4', ['instagram'], { d, deps, prueba: 'ss_performance' });
  await publishQueued('b.mp4', ['instagram'], { d, deps, prueba: 'SS_PERFORMANCE' });
  await publishQueued('c.mp4', ['instagram'], { d, deps, prueba: 'SIEMPRE' });
  assert.deepEqual(vistos, { 'a.mp4': 'SS_PERFORMANCE', 'b.mp4': undefined, 'c.mp4': 'MANUAL' });
});
