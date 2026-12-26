const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const ffmpeg = require('../../services/video/ffmpeg');

const PLAN = [
  { path: 'a.mp4', tipo: 'video', start: 2, duration: 5, loop: false },
  { path: 'b.mp4', tipo: 'video', start: 0, duration: 5, loop: true },
  { path: 'c.jpg', tipo: 'foto', start: 0, duration: 4, loop: false }
];

test('buildArgs: entradas por toma, vertical 1080x1920, voz, subtítulos y titular', () => {
  const args = ffmpeg.buildArgs({ plan: PLAN, audioPath: 'voz.m4a', srtPath: 'C:\\tmp\\subs.srt', titularSrtPath: '/tmp/tit.srt', output: 'out.mp4', durationS: 14 });
  const s = args.join(' ');
  assert.match(s, /-ss 2 -t 5 -i a\.mp4/);
  assert.match(s, /-stream_loop -1 -t 5 -i b\.mp4/);
  assert.match(s, /-i c\.jpg -i voz\.m4a/);
  const filtro = args[args.indexOf('-filter_complex') + 1];
  assert.match(filtro, /\[0:v\]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920/);
  assert.match(filtro, /zoompan=.*d=120:s=1080x1920:fps=30/);
  assert.match(filtro, /\[v0\]\[v1\]\[v2\]concat=n=3:v=1:a=0\[cat\]/);
  assert.match(filtro, /subtitles='C\\:\/tmp\/subs\.srt'/, 'ruta de Windows escapada');
  assert.match(filtro, /\[subs\]subtitles='\/tmp\/tit\.srt'.*Alignment=6,MarginV=30'\[tit\]/);
  assert.deepEqual(args.slice(args.indexOf('-map'), args.indexOf('-map') + 4), ['-map', '[tit]', '-map', '3:a']);
  assert.equal(args[args.length - 1], 'out.mp4');
  assert.match(s, /-t 14 -movflags/);
});

test('buildArgs: sin subtítulos usa el video concatenado; sin plan da error', () => {
  const args = ffmpeg.buildArgs({ plan: PLAN.slice(0, 1), audioPath: 'v.m4a', output: 'o.mp4' });
  assert.deepEqual(args.slice(args.indexOf('-map'), args.indexOf('-map') + 2), ['-map', '[cat]']);
  assert.ok(!args.includes('-t') || args.indexOf('-t') < args.indexOf('-filter_complex'));
  assert.throws(() => ffmpeg.buildArgs({ plan: [] }), /no tiene tomas/);
  assert.equal(ffmpeg.escapeFilterPath("D:\\Viajes\\it's.srt"), "D\\:/Viajes/it\\'s.srt");
});

function fakeSpawn(code, { stderr = '', error } = {}) {
  return () => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    setImmediate(() => {
      if (error) return child.emit('error', new Error(error));
      child.stderr.emit('data', stderr);
      child.emit('close', code);
    });
    return child;
  };
}

test('run: resuelve con código 0 y explica los errores', async () => {
  await ffmpeg.run(['-version'], { spawn: fakeSpawn(0) });
  await assert.rejects(ffmpeg.run([], { spawn: fakeSpawn(1, { stderr: 'archivo dañado' }) }), /código 1: archivo dañado/);
  await assert.rejects(ffmpeg.run([], { bin: 'ffx', spawn: fakeSpawn(0, { error: 'ENOENT' }) }), /No se pudo correr ffx: ENOENT.*FFmpeg/);
});

test('probeDuration: número redondeado o null', async () => {
  assert.equal(await ffmpeg.probeDuration('a', { execFile: (_b, _a, cb) => cb(null, '12.3456\n') }), 12.35);
  assert.equal(await ffmpeg.probeDuration('a', { execFile: (_b, _a, cb) => cb(new Error('x'), '') }), null);
  assert.equal(await ffmpeg.probeDuration('a', { execFile: (_b, _a, cb) => cb(null, 'N/A') }), null);
});

test('probeSonido: suena solo si pasa de -60 dB; en silencio, sin pista o con error es mudo', async () => {
  const con = (err, texto) => ffmpeg.probeSonido('a.mp4', { execFile: (_b, _a, cb) => cb(err, '', texto) });
  assert.equal(await con(null, '[Parsed] max_volume: -4.4 dB'), true);
  assert.equal(await con(null, '[Parsed] max_volume: 0.0 dB'), true);
  assert.equal(await con(null, '[Parsed] max_volume: -91.0 dB'), false, 'pista de audio en silencio');
  assert.equal(await con(null, 'nada'), false);
  assert.equal(await con(new Error('sin pista de audio'), 'max_volume: -4.4 dB'), false);
});

test('buildArgs con personaje: dos imágenes en bucle, boca abierta solo mientras habla y subtítulos al medio', () => {
  const { buildArgs, enableHabla } = require('../../services/video/ffmpeg');
  const args = buildArgs({
    plan: [{ path: 'a.mp4', tipo: 'video', start: 0, duration: 5, loop: false }],
    audioPath: 'voz.m4a', srtPath: 'subs.srt', output: 'out.mp4',
    personaje: { cerrada: 'c.png', abierta: 'o.png', habla: [{ start: 0, end: 2 }, { start: 2.5, end: 4 }] }
  });
  assert.deepEqual(args.slice(args.indexOf('c.png') - 3, args.indexOf('o.png') + 1), ['-loop', '1', '-i', 'c.png', '-loop', '1', '-i', 'o.png']);
  const filtro = args[args.indexOf('-filter_complex') + 1];
  assert.match(filtro, /\[2:v\]scale=720:720,format=rgba\[pc\]/, 'ADR-053: Lion más grande');
  assert.match(filtro, /\[3:v\]scale=720:720,format=rgba\[pa\]/);
  assert.match(filtro, /\[cat\]\[pc\]overlay/);
  // Lección del primer video (ADR-030): Lion da saltos grandes en el primer segundo y medio.
  assert.match(filtro, /y='H-h-40-12\*abs\(sin\(t\*2\.2\)\)-90\*abs\(sin\(t\*8\)\)\*max\(0,1-t\/1\.5\)'/);
  assert.match(filtro, /enable='\(between\(t,0,2\)\+between\(t,2\.5,4\)\)\*lt\(mod\(t,0\.3\),0\.15\)'/);
  assert.match(filtro, /\[p2\]subtitles='subs\.srt'.*Alignment=10/);
  assert.equal(args[args.indexOf('-map') + 1], '[subs]');
  assert.equal(args[args.lastIndexOf('-map') + 1], '1:a', 'el audio sigue siendo la voz');
  assert.equal(enableHabla([]), '0');
  assert.equal(enableHabla(undefined), '0');
});

test('color: cada toma sale con colores vivos (saturación 1,5); configurable y 1 la deja igual', () => {
  const { buildArgs, saturacionDe, SATURACION } = require('../../services/video/ffmpeg');
  const plan = [{ path: 'a.mp4', tipo: 'video', start: 0, duration: 3, loop: false }, { path: 'b.jpg', tipo: 'foto', start: 0, duration: 3, loop: false }];
  const filtro = (o) => { const a = buildArgs({ plan, audioPath: 'v.m4a', output: 'o.mp4', ...o }); return a[a.indexOf('-filter_complex') + 1]; };
  assert.equal(SATURACION, 1.5);
  assert.equal((filtro({}).match(/eq=saturation=1\.5:contrast=1\.06/g) || []).length, 2, 'videos y fotos');
  assert.match(filtro({ saturacion: 1.8 }), /eq=saturation=1\.8/);
  assert.doesNotMatch(filtro({ saturacion: 1 }), /eq=/);
  assert.equal(saturacionDe('1.5'), 1.5);
  assert.equal(saturacionDe(undefined), 1.5);
  assert.equal(saturacionDe(''), 1.5);
  assert.equal(saturacionDe('mucho'), 1.5);
  assert.equal(saturacionDe(9), 1.5);
  assert.equal(saturacionDe(0), 0);
});

test('ADR-053: cada toma de video se acerca despacio; las fotos siguen con su zoompan', () => {
  const { buildArgs, zoomLento, ZOOM_TOMA } = require('../../services/video/ffmpeg');
  assert.equal(ZOOM_TOMA, 0.06);
  assert.equal(zoomLento(5), "scale=w='2*trunc(540*(1+0.06*min(t/5,1)))':h='2*trunc(960*(1+0.06*min(t/5,1)))':eval=frame,crop=1080:1920");
  assert.match(zoomLento(0), /min\(t\/0\.1,1\)/, 'sin duración no divide por cero');
  const args = buildArgs({ plan: PLAN, audioPath: 'v.m4a', output: 'o.mp4' });
  const filtro = args[args.indexOf('-filter_complex') + 1];
  assert.equal((filtro.match(/eval=frame,crop=1080:1920/g) || []).length, 2, 'las dos tomas de video');
  assert.match(filtro, /setpts=PTS-STARTPTS,scale=w=.*,setsar=1,format=yuv420p\[v0\]/);
});

test('ADR-053: subtítulos .ass con la carpeta de Poppins y captura real encima en sus segundos', () => {
  const { buildArgs, buildGanchoArgs, FUENTE_SUBS } = require('../../services/video/ffmpeg');
  assert.equal(FUENTE_SUBS, 'Poppins ExtraBold');
  const args = buildArgs({
    plan: PLAN.slice(0, 1), audioPath: 'v.m4a', output: 'o.mp4', assPath: 'C:\\t\\s.ass', fuentesDir: '/r/assets/fuentes',
    personaje: { cerrada: 'c.png', abierta: 'o.png', habla: [] }, pruebaImagen: { imagen: 'chat.png', start: 4, end: 7.5 }
  });
  assert.deepEqual(args.slice(args.indexOf('chat.png') - 3, args.indexOf('chat.png') + 1), ['-loop', '1', '-i', 'chat.png']);
  const filtro = args[args.indexOf('-filter_complex') + 1];
  assert.match(filtro, /\[4:v\]scale=860:-2,format=rgba\[cap\]/, 'después de la voz y las dos poses');
  assert.match(filtro, /\[p2\]\[cap\]overlay=x=110:y=650:shortest=1:enable='between\(t,4,7\.5\)'\[prueba\]/);
  assert.match(filtro, /\[prueba\]subtitles='C\\:\/t\/s\.ass':fontsdir='\/r\/assets\/fuentes'\[ass\]/);
  assert.equal(args[args.indexOf('-map') + 1], '[ass]');
  const sinPersonaje = buildArgs({ plan: PLAN.slice(0, 1), audioPath: 'v.m4a', output: 'o.mp4', pruebaImagen: { imagen: 'chat.png', start: 1, end: 2 } });
  assert.match(sinPersonaje[sinPersonaje.indexOf('-filter_complex') + 1], /\[2:v\]scale=860/);
  const srt = buildArgs({ plan: PLAN.slice(0, 1), audioPath: 'v.m4a', output: 'o.mp4', srtPath: 's.srt', fuentesDir: 'f' });
  assert.match(srt[srt.indexOf('-filter_complex') + 1], /subtitles='s\.srt':fontsdir='f':force_style='FontName=Poppins ExtraBold,/);
  const g = buildGanchoArgs({ video: 'v.mp4', ganchoSrtPath: 'g.srt', salida: 's.mp4', fuentesDir: 'f' });
  assert.match(g[g.indexOf('-filter_complex') + 1], /subtitles='g\.srt':fontsdir='f':force_style='FontName=Poppins ExtraBold,/);
});
