// Gancho del video en los estados del WhatsApp 313 (ADR-039). Sin WhatsApp real: carpetas temporales y FFmpeg falso.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const queue = require('../../services/publisher/queue');
const { publishQueued, redesPorDefecto } = require('../../services/publisher/publishQueued');
const est = require('../../services/publisher/estadoWhatsapp');
const { enviarABandeja } = require('../../services/video/bandeja');

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));

// FFmpeg falso: escribe una "foto" en el archivo de salida (último argumento).
const ffmpegFalso = (llamadas = []) => async (args) => { llamadas.push(args); fs.writeFileSync(args[args.length - 1], 'JPG'); };

function piezaEnBandeja({ redes = 'facebook,whatsapp', gancho, texto = 'Mientras tú cenas, tu agente agenda.\n\n#citas #negocio' } = {}) {
  const d = queue.dirs(tmp('bandeja-'));
  queue.ensure(d);
  fs.writeFileSync(path.join(d.pending, 'reel.mp4'), 'VIDEO');
  fs.writeFileSync(path.join(d.pending, 'reel.txt'), texto);
  fs.writeFileSync(path.join(d.pending, 'reel.redes'), redes);
  if (gancho) fs.writeFileSync(path.join(d.pending, 'reel.gancho'), gancho);
  return d;
}

const metaFalso = (llamadas = []) => ({
  publishFacebookMedia: async (x) => { llamadas.push(x); return { success: true, data: { id: '987654' } }; }
});

test('linkPublico: Facebook primero; YouTube solo si es público', () => {
  assert.equal(est.linkPublico({ resultados: { facebook: { success: true, data: { id: '123' } } } }), 'https://www.facebook.com/watch/?v=123');
  assert.equal(est.linkPublico({ resultados: { facebook: { success: true, data: { id: '1_2' } } } }), 'https://www.facebook.com/1_2');
  assert.equal(est.linkPublico({ hecho: { facebook: '555' } }), 'https://www.facebook.com/watch/?v=555', 'un reintento usa el id ya anotado');
  assert.equal(est.linkPublico({ hecho: { facebook: true } }), null, 'sin id no hay link');
  assert.equal(est.linkPublico({ resultados: { youtube: { success: true, data: { id: 'abc' } } }, env: {} }), null, 'YouTube privado no sirve');
  assert.equal(est.linkPublico({ resultados: { youtube: { success: true, data: { id: 'abc' } } }, env: { YOUTUBE_PRIVACIDAD: 'public' } }), 'https://youtube.com/shorts/abc');
});

test('ganchoDe: usa el .gancho o la primera línea, sin hashtags y corto', () => {
  assert.equal(est.ganchoDe({ gancho: '¿Te escriben de noche?', texto: 'otra cosa' }), '¿Te escriben de noche?');
  assert.equal(est.ganchoDe({ texto: '\nTu agente agenda #citas #pilates\nsegunda línea' }), 'Tu agente agenda');
  const largo = est.ganchoDe({ texto: 'palabra '.repeat(60) });
  assert.ok(largo.length <= est.MAX_GANCHO && largo.endsWith('…'));
  assert.equal(est.ganchoDe({}), '');
});

test('textoDelEstado: gancho + link, sin el video', () => {
  const t = est.textoDelEstado({ gancho: 'Mira esto' }, 'https://www.facebook.com/watch/?v=1');
  assert.equal(t, 'Mira esto\n\nMíralo completo aquí 👉 https://www.facebook.com/watch/?v=1');
});

test('argsPortada saca un solo cuadro del segundo 1 en JPG', () => {
  const a = est.argsPortada('/v.mp4', '/f.jpg.parcial');
  assert.deepEqual(a.slice(a.indexOf('-ss'), a.indexOf('-ss') + 2), ['-ss', '1']);
  assert.ok(a.includes('-frames:v') && a[a.indexOf('-frames:v') + 1] === '1');
  assert.equal(a[a.indexOf('-f') + 1], 'mjpeg', 'formato explícito: el nombre .parcial no dice que es JPG');
  assert.equal(a.at(-1), '/f.jpg.parcial');
});

test('dejarEnEstados: sin carpeta, sin link o sin FFmpeg no deja nada', async () => {
  const item = { archivo: 'r.mp4', tipo: 'video', ruta: '/r.mp4', hecho: {} };
  const ok = { facebook: { success: true, data: { id: '1' } } };
  assert.match((await est.dejarEnEstados(item, { resultados: ok, env: {} })).error, /WA_ESTADOS_DIR/);
  assert.match((await est.dejarEnEstados(item, { resultados: ok, env: { WA_ESTADOS_DIR: '/no/existe/x' } })).error, /No encuentro/);
  const carpeta = tmp('estados-');
  assert.match((await est.dejarEnEstados(item, { resultados: {}, env: { WA_ESTADOS_DIR: carpeta } })).error, /Sin link público/);
  const r = await est.dejarEnEstados(item, { resultados: ok, env: { WA_ESTADOS_DIR: carpeta } });
  assert.match(r.error, /FFmpeg/);
  assert.deepEqual(fs.readdirSync(carpeta), [], 'si falla, borra el texto y la foto a medias');
});

test('dejarEnEstados: deja portada .jpg y su .txt, sin copiar el video', async () => {
  const carpeta = tmp('estados-');
  const llamadas = [];
  const item = { archivo: 'reel.mp4', tipo: 'video', ruta: '/x/reel.mp4', hecho: {}, gancho: 'Tu agente agenda' };
  const r = await est.dejarEnEstados(item, {
    resultados: { facebook: { success: true, data: { id: '77' } } }, env: { WA_ESTADOS_DIR: carpeta }, run: ffmpegFalso(llamadas), ahora: new Date(2026, 11, 23, 21, 5)
  });
  assert.equal(r.success, true);
  assert.equal(r.data.id, '20261223-2105_reel.jpg');
  assert.deepEqual(fs.readdirSync(carpeta).sort(), ['20261223-2105_reel.jpg', '20261223-2105_reel.txt']);
  assert.match(fs.readFileSync(path.join(carpeta, '20261223-2105_reel.txt'), 'utf8'), /watch\/\?v=77/);
  assert.ok(!fs.readdirSync(carpeta).some((f) => f.endsWith('.mp4')), 'nunca el video completo');
  assert.equal(llamadas[0][llamadas[0].indexOf('-i') + 1], '/x/reel.mp4');
});

test('dejarEnEstados: una foto se copia con su misma extensión', async () => {
  const carpeta = tmp('estados-');
  const foto = path.join(tmp('foto-'), 'post.png');
  fs.writeFileSync(foto, 'PNG');
  const r = await est.dejarEnEstados({ archivo: 'post.png', tipo: 'imagen', ruta: foto, hecho: { facebook: '1_2' }, texto: 'Hola' }, { env: { WA_ESTADOS_DIR: carpeta } });
  assert.equal(r.success, true);
  assert.ok(r.data.id.endsWith('_post.png'));
});

test('publishQueued: el estado va de último, con el link de Facebook de esa misma publicación', async () => {
  const d = piezaEnBandeja({ redes: 'whatsapp,facebook', gancho: '¿Te escriben de noche?' });
  const carpeta = tmp('estados-');
  const r = await publishQueued('reel.mp4', null, {
    d, deps: { metaPublisher: metaFalso(), env: { WA_ESTADOS_DIR: carpeta, PUBLIC_MEDIA_BASE_URL: 'https://x/m' }, run: ffmpegFalso() }
  });
  assert.equal(r.success, true);
  assert.deepEqual(Object.keys(r.resultados), ['facebook', 'whatsapp']);
  assert.match(r.resultados.whatsapp.data.link, /watch\/\?v=987654/);
  const txt = fs.readdirSync(carpeta).find((f) => f.endsWith('.txt'));
  assert.match(fs.readFileSync(path.join(carpeta, txt), 'utf8'), /^¿Te escriben de noche\?/);
  assert.ok(fs.readdirSync(d.done).some((f) => f.endsWith('_reel.gancho')), 'el .gancho se va con la pieza a publicados');
  assert.ok(!fs.existsSync(path.join(d.pending, 'reel.gancho')));
});

test('publishQueued: si Facebook falla, el estado no sale y la pieza queda para reintentar', async () => {
  const d = piezaEnBandeja();
  const carpeta = tmp('estados-');
  const meta = { publishFacebookMedia: async () => ({ success: false, error: 'caído' }) };
  const r = await publishQueued('reel.mp4', null, { d, deps: { metaPublisher: meta, env: { WA_ESTADOS_DIR: carpeta, PUBLIC_MEDIA_BASE_URL: 'https://x/m' }, run: ffmpegFalso() } });
  assert.equal(r.success, false);
  assert.match(r.resultados.whatsapp.error, /Sin link público/);
  assert.deepEqual(fs.readdirSync(carpeta), []);
  assert.ok(fs.existsSync(path.join(d.pending, 'reel.mp4')));
});

test('publishQueued: en el reintento usa el id de Facebook ya anotado y no lo vuelve a publicar', async () => {
  const d = piezaEnBandeja();
  queue.marcarRedHecha('reel.mp4', 'facebook', '4242', d);
  const llamadas = [];
  const carpeta = tmp('estados-');
  const r = await publishQueued('reel.mp4', null, { d, deps: { metaPublisher: metaFalso(llamadas), env: { WA_ESTADOS_DIR: carpeta }, run: ffmpegFalso() } });
  assert.equal(r.success, true);
  assert.equal(llamadas.length, 0, 'Facebook no se repite');
  assert.match(r.resultados.whatsapp.data.link, /4242/);
});

test('redesPorDefecto suma el estado del 313 solo con WA_ESTADOS_DIR', () => {
  assert.ok(!redesPorDefecto({}).includes('whatsapp'));
  const r = redesPorDefecto({ WA_ESTADOS_DIR: '/x' });
  assert.equal(r.at(-1), 'whatsapp');
});

test('enviarABandeja deja el titular como gancho del estado', () => {
  const d = queue.dirs(tmp('bandeja-'));
  const video = path.join(tmp('v-'), 'dia.mp4');
  fs.writeFileSync(video, 'V');
  enviarABandeja({ archivo: video, titular: '  ¿Pierdes citas de noche?  ', texto: 't', redes: ['facebook'] }, { d });
  assert.equal(fs.readFileSync(path.join(d.pending, 'dia.gancho'), 'utf8'), '¿Pierdes citas de noche?');
  enviarABandeja({ archivo: video, texto: 'sin titular', redes: ['facebook'] }, { d: queue.dirs(tmp('b2-')) });
});
