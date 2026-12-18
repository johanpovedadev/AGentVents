const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { produceVideo, formatResult, nombreSalida } = require('../../services/video/producer');
const { createFakeDb } = require('../social/fakeDb');

const licensed = async () => ({ success: true });
const NOW = () => new Date('2026-12-18T15:00:00Z');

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
  assert.equal(r.data.clips.length, 3);
  assert.equal(r.data.subtitulos, true);
  assert.equal(corridas.length, 2, 'una para la voz simulada y otra para el video');
  const filtro = corridas[1][corridas[1].indexOf('-filter_complex') + 1];
  assert.match(filtro, /subtitulos\.srt/);
  assert.match(filtro, /titular\.srt/);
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
  assert.match((await produceVideo({ tenantId: 1, carpeta: vacia, texto: 'hola' }, deps)).error, /no tiene videos ni fotos/);
  assert.match((await produceVideo({ tenantId: 1, carpeta: path.join(vacia, 'no'), texto: 'hola' }, deps)).error, /No encuentro la carpeta/);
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
