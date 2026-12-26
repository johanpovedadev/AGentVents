const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const d = require('../../services/video/diseccion');
const { main, nombreSeguro } = require('../../scripts/diseccionarVideo');

// Salidas de FFmpeg copiadas del formato real (medidas en la nube el 23 dic 2026 sobre un video de Lion).
const PROBE = JSON.stringify({ streams: [{ codec_type: 'video', width: 1080, height: 1920 }, { codec_type: 'audio' }], format: { duration: '18.000000' } });
const PROBE_SIN_AUDIO = JSON.stringify({ streams: [{ codec_type: 'video', width: 1080, height: 1920 }], format: { duration: '45.0' } });
const ESCENAS = '[Parsed_showinfo_1] n:0 pts:270000 pts_time:3 duration\n[Parsed_showinfo_1] n:1 pts_time:6.5 x\n[Parsed_showinfo_1] n:2 pts_time:6.5 repetido\npts_time:0 inicio';
const SILENCIOS = '[silencedetect] silence_start: 0\n[silencedetect] silence_end: 0.42 | silence_duration: 0.42\n[silencedetect] silence_start: 16.1\n';

/** execFile falso: responde según el programa y el filtro, como lo haría FFmpeg. */
function fakeExec({ probe = PROBE, escenas = ESCENAS, silencios = SILENCIOS, falla = false, cuadrosOk = true } = {}) {
  const llamadas = [];
  const fn = (bin, args, _opts, cb) => {
    llamadas.push({ bin, args });
    if (falla) return cb(new Error('no existe'), '', '');
    if (bin.includes('ffprobe')) return cb(null, probe, '');
    if (args.includes('-frames:v')) {
      if (cuadrosOk) fs.writeFileSync(args[args.length - 1], 'jpg');
      return cb(cuadrosOk ? null : new Error('x'), '', '');
    }
    if (args.some((x) => String(x).startsWith('silencedetect'))) return cb(null, '', silencios);
    return cb(null, '', escenas);
  };
  fn.llamadas = llamadas;
  return fn;
}

const ANALISIS_IA = {
  gancho: { texto: '¿Pierdes citas de noche?', tipo: 'pregunta', segundos: 1.5, porQueFrena: 'Toca el dolor del dueño.' },
  tramos: [{ desde: 0, hasta: 3, queHace: 'gancho' }, { desde: 3, hasta: 15, queHace: 'muestra el chat' }],
  textoEnPantalla: [{ segundo: 0, texto: '¿Pierdes citas?' }],
  audio: { voz: 'voz en off', musica: 'suave', efectos: 'pop' },
  rehooks: [{ segundo: 8, como: 'pero espera' }],
  cierre: { segundo: 16, llamadoALaAccion: 'Comenta GUÍA' },
  formato: 'tutorial',
  porQueEngancha: ['Es corto.', 'Muestra el resultado.'],
  comoHacerloConLion: ['Lion pregunta', 'Lion muestra el chat', 'Lion pide GUÍA']
};

test('parsers: cortes, silencios y ffprobe', () => {
  assert.deepEqual(d.parseCortes(ESCENAS), [3, 6.5]);
  assert.deepEqual(d.parseCortes(null), []);
  assert.deepEqual(d.parseSilencios(SILENCIOS, 18), [{ desde: 0, hasta: 0.42 }, { desde: 16.1, hasta: 18 }]);
  assert.deepEqual(d.parseSilencios('silence_end: 3'), []);
  assert.deepEqual(d.parseProbe(PROBE), { duracionS: 18, ancho: 1080, alto: 1920, tieneAudio: true });
  assert.equal(d.parseProbe('no json'), null);
  assert.equal(d.parseProbe({}), null);
  assert.equal(d.parseProbe({ format: { duration: 'x' } }).duracionS, null);
  assert.equal(d.parseProbe({ format: { duration: '5' } }).ancho, null);
});

test('inicioSonido: cuándo arranca la voz, null si todo es silencio o no hay audio', () => {
  assert.equal(d.inicioSonido([], 10), 0);
  assert.equal(d.inicioSonido([{ desde: 2, hasta: 3 }], 10), 0);
  assert.equal(d.inicioSonido([{ desde: 0, hasta: 0.4 }], 10), 0.4);
  assert.equal(d.inicioSonido([{ desde: 0, hasta: 10 }], 10), null);
  assert.equal(d.inicioSonido([{ desde: 0, hasta: null }], 10), null);
  assert.equal(d.inicioSonido([], 10, false), null);
});

test('ritmo y momentos clave', () => {
  assert.deepEqual(d.ritmo([3, 6], 9), { tomas: 3, segundosPorToma: 3, primerCorteS: 3, cortesPor10s: 2.22 });
  assert.deepEqual(d.ritmo([], 9), { tomas: 1, segundosPorToma: 9, primerCorteS: null, cortesPor10s: 0 });
  assert.equal(d.ritmo([1], null).tomas, null);
  // El 3.2 queda fuera porque está a menos de medio segundo del 3.
  assert.deepEqual(d.momentosClave([3, 6], 18), [0, 1, 3, 6.2]);
  assert.deepEqual(d.momentosClave([], 0.5), [0]);
  assert.deepEqual(d.momentosClave([2], null), [0, 1, 2.2, 3]);
  const muchos = d.momentosClave(Array.from({ length: 40 }, (_, i) => 4 + i), 60, 6);
  assert.equal(muchos.length, 6);
  assert.deepEqual(muchos.slice(0, 3), [0, 1, 3]);
});

test('revisarMedicion compara con las lecciones de la oficina', () => {
  const bien = d.revisarMedicion({ duracionS: 18, ritmo: { tomas: 6, segundosPorToma: 3, primerCorteS: 3 }, tieneAudio: true, sonidoDesdeS: 0 });
  assert.ok(bien.every((p) => p.ok));
  const mal = d.revisarMedicion({ duracionS: 45, ritmo: { tomas: 10, segundosPorToma: 4.5, primerCorteS: 9 }, tieneAudio: true, sonidoDesdeS: null });
  assert.ok(mal.every((p) => !p.ok));
  assert.match(mal[0].nota, /tope de 30 s/);
  assert.match(mal[1].nota, /tarde/);
  assert.match(mal[3].nota, /No se oye nada/);
  const unaToma = d.revisarMedicion({ duracionS: null, ritmo: { tomas: 1, segundosPorToma: null, primerCorteS: null }, tieneAudio: false, sonidoDesdeS: null });
  assert.equal(unaToma[0].nota, 'Nunca cambia de toma.');
  assert.match(unaToma[1].nota, /no trae audio/);
  assert.equal(d.revisarMedicion({ duracionS: null, ritmo: { tomas: null, segundosPorToma: null, primerCorteS: null }, tieneAudio: true, sonidoDesdeS: 1 }).length, 1);
});

test('medirVideo usa ffprobe y FFmpeg y junta todo', async () => {
  const exec = fakeExec();
  const m = await d.medirVideo('v.mp4', { execFile: exec, env: {} });
  assert.equal(m.duracionS, 18);
  assert.deepEqual(m.cortes, [3, 6.5]);
  assert.equal(m.sonidoDesdeS, 0.42);
  assert.equal(m.revision.length, 4);
  assert.equal(exec.llamadas[0].bin, 'ffprobe');
  const sinAudio = fakeExec({ probe: PROBE_SIN_AUDIO });
  const m2 = await d.medirVideo('v.mp4', { execFile: sinAudio, env: { FFMPEG_PATH: 'mi-ffmpeg', FFPROBE_PATH: 'mi-ffprobe' } });
  assert.equal(m2.sonidoDesdeS, null);
  assert.equal(sinAudio.llamadas.length, 2, 'sin audio no corre silencedetect');
  assert.equal(sinAudio.llamadas[1].bin, 'mi-ffmpeg');
  await assert.rejects(d.medirVideo('x.mp4', { execFile: fakeExec({ falla: true }), env: {} }), /No pude leer el video/);
});

test('sacarCuadros deja solo los que sí salieron', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuadros-'));
  const c = await d.sacarCuadros('v.mp4', dir, [0, 1.5], { execFile: fakeExec(), env: {} });
  assert.deepEqual(c.map((x) => x.segundo), [0, 1.5]);
  assert.match(c[1].archivo, /cuadro_1_50s\.jpg$/);
  const vacio = await d.sacarCuadros('v.mp4', dir, [9], { execFile: fakeExec({ cuadrosOk: false }), env: {} });
  assert.deepEqual(vacio, []);
});

test('analista simulado arma tramos con la medición, sin inventar', async () => {
  const a = await d.analistaSimulado({ medicion: { cortes: [3, 6], duracionS: 9, ritmo: { primerCorteS: 3 }, sonidoDesdeS: null } });
  assert.equal(a.fuente, 'simulado');
  assert.equal(a.gancho.segundos, 3);
  assert.deepEqual(a.tramos.map((t) => [t.desde, t.hasta]), [[0, 3], [3, 6], [6, 9]]);
  assert.equal(a.audio.voz, 'no se oye');
  const vacio = await d.analistaSimulado();
  assert.equal(vacio.gancho.segundos, null);
  assert.deepEqual(vacio.tramos, []);
  assert.equal(vacio.audio.voz, null);
  assert.equal((await d.analistaSimulado({ medicion: { sonidoDesdeS: 0.5 } })).audio.voz, 'desde el segundo 0.5');
});

test('validarAnalisis y esYoutube', () => {
  assert.throws(() => d.validarAnalisis(null), /objeto/);
  assert.throws(() => d.validarAnalisis({ gancho: 1 }), /faltan/);
  const v = d.validarAnalisis({ ...ANALISIS_IA, formato: undefined, extra: 'no' });
  assert.equal(v.formato, null);
  assert.equal(v.extra, undefined);
  assert.ok(d.esYoutube('https://www.youtube.com/shorts/abc123XYZ'));
  assert.ok(d.esYoutube('https://youtu.be/abc123XYZ'));
  assert.ok(!d.esYoutube('https://www.instagram.com/reel/abc'));
  assert.ok(!d.esYoutube(null));
});

test('defaultAnalista: sin ALLOW_REAL_AI=1 nunca usa la IA real', () => {
  assert.equal(d.defaultAnalista({ GEMINI_API_KEY: 'k' }), d.analistaSimulado);
  assert.equal(d.defaultAnalista({ ALLOW_REAL_AI: '1' }), d.analistaSimulado);
  assert.notEqual(d.defaultAnalista({ ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'k' }), d.analistaSimulado);
});

/** Gemini falso: guarda lo que le mandan y responde el análisis. */
function fakeGemini(respuesta = ANALISIS_IA) {
  const enviados = [];
  class Gemini {
    getGenerativeModel(opts) {
      enviados.push({ opts });
      return { generateContent: async (partes) => { enviados.push({ partes }); return { response: { text: () => JSON.stringify(respuesta) } }; } };
    }
  }
  return { Gemini, enviados };
}

test('geminiAnalista: YouTube va directo y un archivo se sube y se espera', async () => {
  const g = fakeGemini();
  const yt = await d.geminiAnalista({ apiKey: 'k', Gemini: g.Gemini })({ youtubeUrl: 'https://youtu.be/abc123XYZ' });
  assert.equal(yt.fuente, 'gemini');
  assert.equal(g.enviados[1].partes[0].fileData.fileUri, 'https://youtu.be/abc123XYZ');
  assert.equal(g.enviados[1].partes[1].text, d.PROMPT);

  let consultas = 0;
  class FM {
    async uploadFile(archivo, meta) { assert.equal(meta.mimeType, 'video/mp4'); return { file: { name: 'files/1', state: 'PROCESSING' } }; }
    async getFile() { consultas += 1; return consultas < 2 ? { name: 'files/1', state: 'PROCESSING' } : { name: 'files/1', state: 'ACTIVE', uri: 'gs://u', mimeType: 'video/mp4' }; }
  }
  const g2 = fakeGemini();
  const dormidas = [];
  const r = await d.geminiAnalista({ apiKey: 'k', Gemini: g2.Gemini, FileManager: FM, dormir: async (ms) => dormidas.push(ms), esperarMs: 5 })({ archivo: '/tmp/v.mp4' });
  assert.equal(r.gancho.tipo, 'pregunta');
  assert.equal(g2.enviados[1].partes[0].fileData.fileUri, 'gs://u');
  assert.deepEqual(dormidas, [5, 5]);

  class FMFalla {
    async uploadFile() { return { file: { name: 'f', state: 'FAILED' } }; }
    async getFile() { throw new Error('no'); }
  }
  await assert.rejects(d.geminiAnalista({ apiKey: 'k', Gemini: fakeGemini().Gemini, FileManager: FMFalla })({ archivo: '/tmp/v.mp4' }), /FAILED/);
});

test('geminiAnalista sin dormir inyectado usa el temporizador real', async () => {
  class FM {
    async uploadFile() { return { file: { name: 'f', state: 'PROCESSING' } }; }
    async getFile() { return { name: 'f', state: 'ACTIVE', uri: 'u' }; }
  }
  const r = await d.geminiAnalista({ apiKey: 'k', Gemini: fakeGemini().Gemini, FileManager: FM, esperarMs: 1 })({ archivo: '/tmp/v.mp4' });
  assert.equal(r.fuente, 'gemini');
});

test('diseccionar: archivo con medición, cuadros y la IA', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dis-'));
  const r = await d.diseccionar({ archivo: '/tmp/v.mp4', dirCuadros: dir, metricas: { vistas: 900, likes: 30, comentarios: null, score: 4 } }, {
    execFile: fakeExec(), env: {}, analista: async () => ({ fuente: 'gemini', ...ANALISIS_IA })
  });
  assert.ok(r.success);
  assert.deepEqual(r.data.avisos, []);
  assert.ok(r.data.cuadros.length >= 3);
  const md = d.informe(r);
  assert.match(md, /900 vistas, 30 me gusta \(4× lo normal/);
  assert.match(md, /Gancho\*\* \(1\.5 s, pregunta\)/);
  assert.match(md, /Comenta GUÍA/);
  assert.match(md, /Cómo hacerlo con Lion/);
  assert.match(md, /Cambios de toma en/);
});

test('diseccionar: enlaces, IA apagada y IA que falla', async () => {
  assert.equal((await d.diseccionar({})).success, false);
  const ig = await d.diseccionar({ youtubeUrl: 'https://www.instagram.com/reel/x' });
  assert.match(ig.error, /no parece de YouTube/);
  assert.match(d.informe(ig), /Disección de video/);

  const yt = await d.diseccionar({ youtubeUrl: 'https://youtu.be/abc123XYZ' }, { env: {} });
  assert.ok(yt.success);
  assert.equal(yt.data.medicion, null);
  assert.equal(yt.data.avisos.length, 2);
  assert.doesNotMatch(d.informe(yt), /Cómo está hecho/);

  const falla = await d.diseccionar({ archivo: '/tmp/v.mp4' }, { execFile: fakeExec(), env: {}, analista: async () => { throw new Error('cuota'); } });
  assert.match(falla.data.avisos.join(' '), /cuota/);
  assert.deepEqual(falla.data.cuadros, []);
});

test('informe aguanta un análisis de la IA con partes vacías', () => {
  const md = d.informe({ success: true, data: { archivo: null, youtubeUrl: 'https://youtu.be/abc123XYZ', metricas: { vistas: null }, medicion: { revision: [], cortes: [] }, cuadros: [], avisos: [], analisis: { fuente: 'gemini', gancho: { segundos: null }, tramos: [], textoEnPantalla: null, audio: {}, rehooks: [], cierre: { segundo: null }, formato: null, porQueEngancha: 'Una frase.', comoHacerloConLion: null } } });
  assert.match(md, /Gancho\*\* \(\? s, sin tipo\)/);
  assert.match(md, /voz —; música —/);
  assert.match(md, /Una frase\./);
  assert.doesNotMatch(md, /Números públicos/);
});

test('script: guarda la disección, horarios y errores', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-'));
  const r = await main(['--archivo', '/tmp/mi reel.mp4', '--sin-cuadros'], { dir, execFile: fakeExec(), env: {} });
  assert.ok(r.ok);
  assert.ok(fs.existsSync(path.join(r.carpeta, 'diseccion.md')));
  assert.ok(JSON.parse(fs.readFileSync(path.join(r.carpeta, 'diseccion.json'), 'utf8')).medicion);

  const mal = await main(['--youtube', 'https://otra.com/x'], { dir });
  assert.equal(mal.ok, false);

  const h = await main(['--horarios', '--tenant', '1'], { mejoresHorarios: async () => ({ success: false, error: 'Sin licencia SOCIAL' }) });
  assert.equal(h.ok, false);
  assert.match(h.texto, /Sin licencia/);

  const nada = await main([]);
  assert.equal(nada.ok, false);
  assert.equal(nombreSeguro('https://youtu.be/abc'), 'youtu_be_abc');
  assert.equal(nombreSeguro(''), 'video');
});
