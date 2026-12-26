const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { produceVideo, formatResult, nombreSalida, FONDOS_DIR } = require('../../services/video/producer');
const { createFakeDb } = require('../social/fakeDb');

const licensed = async () => ({ success: true });
const NOW = () => new Date('2026-12-18T15:00:00Z'); // viernes: con 'auto' sale el león
const LUNES = () => new Date('2026-12-21T15:00:00Z'); // día del avatar

function archivo(files = ['a.mp4', 'b.mp4', 'c.jpg']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viajes-'));
  for (const f of files) fs.writeFileSync(path.join(dir, f), 'x');
  return dir;
}

test('nombreSalida: fecha + titular sin tildes ni símbolos', () => {
  assert.equal(nombreSalida('¿Cuántas citas pierdes?', NOW()), '2026-12-18_cuantas-citas-pierdes.mp4');
  assert.equal(nombreSalida('', NOW()), '2026-12-18_video.mp4');
  assert.equal(nombreSalida('¿¿??', NOW()), '2026-12-18_video.mp4');
});

test('produceVideo: exige tenant y licencia SOCIAL (falla cerrado)', async () => {
  assert.match((await produceVideo({})).error, /Falta el tenant/);
  const r = await produceVideo({ tenantId: 2 }, { requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }) });
  assert.equal(r.error, 'sin SOCIAL');
});

test('produceVideo con FFmpeg simulado: arma, deja en la cola esperando ✅ y limpia los temporales', async () => {
  const carpeta = archivo();
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trabajo-'));
  const db = createFakeDb();
  const corridas = [];
  const r = await produceVideo(
    { tenantId: 1, carpeta, texto: 'Si contestas tarde el WhatsApp pierdes la cita. Escribe GUÍA.', titular: 'Citas perdidas', salidaDir, tmpDir },
    { requireProduct: licensed, run: async (args) => corridas.push(args), probe: async () => 20, db, now: NOW, env: {} }
  );
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.voz, 'simulada');
  assert.equal(r.data.archivo, path.join(salidaDir, '2026-12-18_citas-perdidas.mp4'));
  assert.equal(r.data.clips.length, 2, 'unos 5 s de voz: una toma cada 3 s');
  assert.ok(r.data.clips.every((c) => c.duracion <= 3));
  assert.equal(r.data.subtitulos, true);
  assert.equal(corridas.length, 2, 'una para la voz simulada y otra para el video');
  const filtro = corridas[1][corridas[1].indexOf('-filter_complex') + 1];
  // ADR-053: una línea palabra por palabra con el titular de 3 s, todo en un .ass con la letra Poppins.
  assert.match(filtro, /subtitulos\.ass'/);
  assert.match(filtro, /fontsdir='[^']*assets\/fuentes'/);
  assert.doesNotMatch(filtro, /titular\.srt/);
  assert.equal(r.data.prueba, null, 'el texto no trae el dato real: sin tarjeta');
  const insert = db.calls.find((c) => /INSERT INTO social\.video_job/.test(c.sql));
  assert.match(insert.sql, /'esperando_aprobacion'/);
  assert.equal(insert.params[0], 1);
  assert.equal(r.data.jobId, 101);
  assert.deepEqual(fs.readdirSync(tmpDir), [], 'temporales borrados');
  assert.match(formatResult(r), /esperando tu ✅/);
});

test('produceVideo: voz grabada sin Whisper usa el texto; sin texto ni titular no pone subtítulos', async () => {
  const carpeta = archivo(['x.jpg']);
  const audio = path.join(carpeta, 'nota.m4a');
  fs.writeFileSync(audio, 'x');
  const corridas = [];
  const deps = { requireProduct: licensed, run: async (a) => corridas.push(a), probe: async () => 12, now: NOW, env: {} };
  const r = await produceVideo({ tenantId: 1, carpeta, voz: 'grabada', audio, salidaDir: carpeta }, deps);
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.subtitulos, false);
  assert.equal(r.data.jobId, null, 'sin base no se guarda en la cola');
  assert.ok(!corridas[0].join(' ').includes('subtitles'));
});

test('produceVideo: errores claros (carpeta vacía, sin carpeta, FFmpeg que falla)', async () => {
  const deps = { requireProduct: licensed, run: async () => { throw new Error('ffmpeg terminó con código 1'); }, probe: async () => 10, now: NOW, env: {} };
  const vacia = fs.mkdtempSync(path.join(os.tmpdir(), 'vacia-'));
  assert.match((await produceVideo({ tenantId: 1, carpeta: vacia, texto: 'hola', formato: 'viajes' }, deps)).error, /no tiene videos ni fotos/);
  assert.match((await produceVideo({ tenantId: 1, carpeta: path.join(vacia, 'no'), texto: 'hola', formato: 'viajes' }, deps)).error, /No encuentro la carpeta/);
  const sinFondos = await produceVideo({ tenantId: 1, carpeta: vacia, texto: 'hola', formato: 'personaje', fondosDir: vacia }, deps);
  assert.match(sinFondos.error, /no tiene videos ni fotos/, 'con Lion y sin fondos tampoco hay video');
  const r = await produceVideo({ tenantId: 1, carpeta: archivo(), texto: 'hola' , salidaDir: vacia }, deps);
  assert.match(r.error, /código 1/);
  assert.match(formatResult(r), /No se pudo armar el video/);
});

function hayFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-hide_banner', '-filters'], { stdio: 'pipe' }).toString().includes('subtitles');
    return true;
  } catch {
    return false;
  }
}

test('de punta a punta con FFmpeg real: sale un MP4 vertical con audio', { skip: !hayFfmpeg() && 'FFmpeg no está instalado' }, async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'viajes-real-'));
  const gen = (args) => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args]);
  gen(['-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30', '-t', '6', path.join(carpeta, 'playa.mp4')]);
  gen(['-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30', '-t', '2', path.join(carpeta, 'corto.mp4')]);
  gen(['-f', 'lavfi', '-i', 'color=c=orange:size=800x600', '-frames:v', '1', path.join(carpeta, 'atardecer.jpg')]);
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-real-'));
  const r = await produceVideo(
    { tenantId: 1, carpeta, texto: 'Si contestas tarde, pierdes la cita. Yo te dejo el WhatsApp contestando solo.', titular: '¿Cuántas citas pierdes?', salidaDir },
    { requireProduct: licensed, now: NOW, env: {} }
  );
  assert.equal(r.success, true, r.error);
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', r.data.archivo]).toString());
  const v = info.streams.find((s) => s.codec_type === 'video');
  assert.deepEqual([v.width, v.height], [1080, 1920]);
  assert.ok(info.streams.some((s) => s.codec_type === 'audio'));
  fs.rmSync(carpeta, { recursive: true, force: true });
  fs.rmSync(salidaDir, { recursive: true, force: true });
});

test('produceVideo auto un viernes: sale con el león y lo guarda como formato personaje', async () => {
  const carpeta = archivo();
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const db = createFakeDb();
  const corridas = [];
  const r = await produceVideo(
    { tenantId: 1, carpeta, texto: 'Hola, soy el león de Lion.', titular: 'León', salidaDir },
    { requireProduct: licensed, run: async (args) => corridas.push(args), probe: async () => 20, db, now: NOW, env: {} }
  );
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.formato, 'personaje');
  const video = corridas[corridas.length - 1];
  assert.ok(video.some((a) => /leon[\\/]cerrada\.png$/.test(a)), 'usa el león');
  assert.match(video[video.indexOf('-filter_complex') + 1], /enable='\(between/);
  const insert = db.calls.find((c) => /INSERT INTO social\.video_job/.test(c.sql));
  assert.equal(insert.params[1], 'personaje');
  assert.match(formatResult(r), /con el león/);
});

test('produceVideo auto el lunes con avatar: una sola toma, la voz sale del video del avatar', async () => {
  const carpeta = archivo(['yo_avatar.mp4']);
  const avatar = path.join(carpeta, 'yo_avatar.mp4');
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const corridas = [];
  const r = await produceVideo(
    { tenantId: 1, avatar, texto: 'Esta semana te cuento cómo no perder citas.', titular: 'Lunes', salidaDir },
    { requireProduct: licensed, run: async (args) => corridas.push(args), probe: async () => 12, now: LUNES, env: {} }
  );
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.formato, 'avatar');
  assert.equal(r.data.voz, 'grabada');
  assert.deepEqual(r.data.clips.map((c) => c.path), [avatar]);
  const video = corridas[corridas.length - 1];
  assert.equal(video.filter((a) => a === avatar).length, 2, 'el avatar es la toma y también el audio');
  assert.ok(!video.some((a) => /cerrada\.png$/.test(a)), 'sin león');
  assert.match(formatResult(r), /con tu avatar/);
});

test('produceVideo: el lunes sin avatar sale el león con aviso; formato inválido o avatar forzado sin archivo dan error', async () => {
  const carpeta = archivo();
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const deps = { requireProduct: licensed, run: async () => {}, probe: async () => 20, now: LUNES, env: {} };
  const r = await produceVideo({ tenantId: 1, carpeta, texto: 'Hola', salidaDir }, deps);
  assert.equal(r.data.formato, 'personaje');
  assert.match(formatResult(r), /⚠️ Hoy tocaba el video con tu avatar/);
  assert.match((await produceVideo({ tenantId: 1, carpeta, formato: 'avatar' }, deps)).error, /--avatar/);
  assert.match((await produceVideo({ tenantId: 1, carpeta, formato: 'dibujo' }, deps)).error, /Formato no válido/);
  const viajes = await produceVideo({ tenantId: 1, carpeta, texto: 'Hola', salidaDir, formato: 'viajes' }, deps);
  assert.equal(viajes.data.formato, 'viajes');
  assert.match(formatResult(viajes), /solo con tus viajes/);
});

test('produceVideo con Lion sin tus fotos (servidor): sale sobre los fondos de la marca y lo avisa', async () => {
  const corridas = [];
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const deps = { requireProduct: licensed, run: async (a) => corridas.push(a), probe: async () => 10, now: NOW, env: {} };
  for (const carpeta of [path.join(salidaDir, 'no-existe'), fs.mkdtempSync(path.join(os.tmpdir(), 'vacia-'))]) {
    const r = await produceVideo({ tenantId: 1, carpeta, texto: 'Hola, soy Lion', titular: 'T', formato: 'personaje', salidaDir }, deps);
    assert.equal(r.success, true, r.error);
    assert.match(r.data.aviso, /fondos de la marca/);
    assert.ok(r.data.clips.every((c) => c.path.includes(path.join('assets', 'fondos'))), 'solo fondos propios');
  }
  const conFotos = await produceVideo({ tenantId: 1, carpeta: archivo(['a.jpg']), texto: 'Hola', formato: 'personaje', salidaDir }, deps);
  assert.equal(conFotos.data.aviso, null, 'con tus fotos no hay aviso');
  assert.ok(fs.readdirSync(FONDOS_DIR).filter((f) => f.endsWith('.png')).length >= 4, 'los fondos vienen en el repo');
});

test('produceVideo: colores vivos por defecto; VIDEO_SATURACION=1 los deja como vienen', async () => {
  const carpeta = archivo(['a.mp4']);
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const filtros = [];
  const run = async (args) => { if (args.includes('-filter_complex')) filtros.push(args[args.indexOf('-filter_complex') + 1]); };
  const base = { tenantId: 1, carpeta, texto: 'Hola, soy Lion.', titular: 'Color', salidaDir, formato: 'viajes' };
  await produceVideo(base, { requireProduct: licensed, run, probe: async () => 20, now: NOW, env: {} });
  await produceVideo(base, { requireProduct: licensed, run, probe: async () => 20, now: NOW, env: { VIDEO_SATURACION: '1' } });
  await produceVideo({ ...base, saturacion: 1.6 }, { requireProduct: licensed, run, probe: async () => 20, now: NOW, env: {} });
  assert.match(filtros[0], /eq=saturation=1\.5/);
  assert.doesNotMatch(filtros[1], /eq=/);
  assert.match(filtros[2], /eq=saturation=1\.6/);
});

test('produceVideo: el dato real sale en tarjeta con su fuente, o la captura real si existe', async () => {
  const carpeta = archivo();
  const salidaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salida-'));
  const texto = 'El agente que instalé en un estudio de pilates contestó 96 mensajes en 15 chats en una semana.';
  let ass = '';
  const correr = async (args) => {
    const i = args.indexOf('-filter_complex');
    if (i < 0) return;
    const m = /subtitles='([^']+\.ass)'/.exec(args[i + 1]);
    if (m) ass = fs.readFileSync(m[1].replace(/\\:/g, ':'), 'utf8');
  };
  const deps = { requireProduct: licensed, run: correr, probe: async () => 20, now: NOW, env: {} };
  const r = await produceVideo({ tenantId: 1, carpeta, texto, titular: 'Prueba', salidaDir }, deps);
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.prueba, 'tarjeta');
  assert.match(ass, /Numero,,0,0,0,,\{[^}]*\}96/);
  assert.match(ass, /Fuente: informe diario del agente, 18 dic 2026\\NUn estudio de pilates en Bogotá/);

  const captura = path.join(salidaDir, 'chat-sin-nombres.png');
  fs.writeFileSync(captura, 'png');
  const corridas = [];
  const conCaptura = await produceVideo({ tenantId: 1, carpeta, texto, salidaDir, pruebaImagen: captura }, { ...deps, run: async (a) => corridas.push(a) });
  assert.equal(conCaptura.data.prueba, 'captura');
  const args = corridas[corridas.length - 1];
  assert.ok(args.includes(captura), 'la captura entra como imagen');
  assert.match(args[args.indexOf('-filter_complex') + 1], /overlay=x=110:y=650:shortest=1:enable='between\(t,/);
});
