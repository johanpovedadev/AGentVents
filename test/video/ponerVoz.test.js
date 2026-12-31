const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pv = require('../../services/video/ponerVoz');

// Los videos apartados el 29 dic viven en contenido/descartados: sus guiones se siguen revisando por si se rehacen.
const CONTENIDO = path.join(__dirname, '..', '..', 'contenido');
const deVideo = (archivo) => {
  for (const d of ['voz', 'descartados']) {
    const f = path.join(CONTENIDO, d, archivo);
    if (fs.existsSync(f)) return f;
  }
  return path.join(CONTENIDO, 'voz', archivo);
};
const baseDeVideo = (nombre) => deVideo(`${nombre}.voz.json`).replace(/\.voz\.json$/, '');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'poner-voz-test-')); }

// Voz simulada: nunca se gasta nada en las pruebas. Cada frase "dura" 1 s por cada 2 palabras.
function vozFalsa(llamadas = []) {
  return async ({ voz, texto, dir }) => {
    llamadas.push({ voz, texto });
    const p = path.join(dir, 'voz.mp3'); fs.writeFileSync(p, 'audio');
    return { path: p, durationS: texto.split(/\s+/).length / 2, voz };
  };
}

function entorno() {
  const base = tmp();
  const env = {
    VOZ_PENDIENTES_DIR: path.join(base, 'pendientes'),
    VOZ_CONTENIDO_DIR: path.join(base, 'contenido'),
    VOZ_HECHOS_FILE: path.join(base, 'hechos.json')
  };
  fs.mkdirSync(env.VOZ_PENDIENTES_DIR); fs.mkdirSync(env.VOZ_CONTENIDO_DIR);
  const bandeja = { base: path.join(base, 'publicar'), pending: path.join(base, 'publicar', 'pendientes'), done: path.join(base, 'publicar', 'publicados'), rejected: path.join(base, 'publicar', 'descartados') };
  return { base, env, bandeja };
}

const LINEAS = [{ inicio: 0, fin: 4, voz: 'uno dos tres cuatro' }, { inicio: 4, fin: 6, voz: 'cinco seis siete ocho nueve diez' }];

test('tempo: acelera solo lo que no cabe, y nunca más de 1,35x', () => {
  assert.deepEqual(pv.tempoPara(2, 0, 4), { tempo: 1, rapida: false });
  assert.deepEqual(pv.tempoPara(4.2, 0, 4), { tempo: 1.091, rapida: false });
  assert.deepEqual(pv.tempoPara(9, 0, 4), { tempo: pv.TEMPO_MAX, rapida: true });
});

test('guion por frases: revisa que cada frase tenga tiempos y texto', () => {
  assert.deepEqual(pv.leerLineas(JSON.stringify([{ inicio: 0, fin: 2, voz: ' hola ', subtitulo: ['x'] }])), [{ inicio: 0, fin: 2, voz: 'hola' }]);
  assert.throws(() => pv.leerLineas('{no'), /JSON válido/);
  assert.throws(() => pv.leerLineas('[]'), /no trae frases/);
  assert.throws(() => pv.leerLineas('[{"inicio":3,"fin":2,"voz":"x"}]'), /frase 1 tiene mal/);
  assert.throws(() => pv.leerLineas('[{"inicio":0,"fin":2}]'), /no dice qué leer/);
});

test('mezcla: cada frase en su segundo, el video se copia tal cual', () => {
  const args = pv.buildMezclaArgs({ video: 'v.mp4', frases: [{ path: 'a.mp3', inicio: 0, tempo: 1 }, { path: 'b.mp3', inicio: 4.5, tempo: 1.2 }], duracionS: 49, salida: 's.mp4' });
  const filtro = args[args.indexOf('-filter_complex') + 1];
  assert.match(filtro, /\[1:a\]atempo=1,adelay=80\|80\[a0\]/);
  assert.match(filtro, /\[2:a\]atempo=1\.2,adelay=4580\|4580\[a1\]/);
  assert.match(filtro, /amix=inputs=2:duration=longest:normalize=0,apad,atrim=0:49\.000\[voz\]/);
  assert.deepEqual(args.slice(args.indexOf('-map'), args.indexOf('-map') + 6), ['-map', '0:v', '-map', '[voz]', '-c:v', 'copy']);
  assert.equal(args[args.length - 1], 's.mp4');
});

test('mezcla con música: el sonido del video queda a la mitad y se agacha cuando habla Lion', () => {
  const base = { video: 'v.mp4', frases: [{ path: 'a.mp3', inicio: 0, tempo: 1 }], duracionS: 10, salida: 's.mp4' };
  const filtroDe = (a) => a[a.indexOf('-filter_complex') + 1];
  const con = pv.buildMezclaArgs({ ...base, fondo: true });
  assert.match(filtroDe(con), /\[0:a:0\][^;]*volume=0\.5[^;]*\[musica\]/);
  assert.match(filtroDe(con), /\[musica\]\[llave\]sidechaincompress=/);
  assert.match(filtroDe(con), /\[lion\]\[bajita\]amix=inputs=2[^;]*alimiter=limit=0\.95[^;]*\[voz\]$/);
  assert.deepEqual(con.slice(con.indexOf('-map')), pv.buildMezclaArgs(base).slice(pv.buildMezclaArgs(base).indexOf('-map')), 'lo demás no cambia');
  assert.doesNotMatch(filtroDe(pv.buildMezclaArgs(base)), /0:a|sidechain|alimiter/, 'un video mudo se arma igual que antes');
});

test('poner voz a un video: una voz por frase, avisa la que queda muy rápida', async () => {
  const llamadas = []; let corrida;
  const r = await pv.ponerVozAVideo({ video: 'v.mp4', lineas: LINEAS, salida: 'out.mp4', voz: 'simulada' },
    { voice: vozFalsa(llamadas), run: async (a) => { corrida = a; }, probe: async () => 6 });
  assert.deepEqual(llamadas.map((l) => l.texto), LINEAS.map((l) => l.voz));
  assert.equal(r.avisos.length, 2);
  assert.match(r.avisos[0], /frase 2 va a 1\.35x/);
  assert.match(r.avisos[1], /se pasa 0\.2 s del final/, 'avisa que se corta al final en vez de montarse');
  assert.equal(corrida[corrida.length - 1], 'out.mp4');
});

test('fila: sin videos no hace nada; con voz simulada no manda nada a la bandeja', async () => {
  const { env, bandeja } = entorno();
  const vacia = await pv.procesarFila({}, { env, bandeja });
  assert.equal(vacia.mensaje, 'No hay videos esperando voz.');
  assert.match(pv.formatResultado(vacia), /No hay videos/);
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'reel.mp4'), 'v');
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'reel.voz.json'), JSON.stringify(LINEAS));
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'sin-guion.mp4'), 'v');
  const r = await pv.procesarFila({}, { env, bandeja });
  assert.equal(r.success, false);
  assert.match(r.error, /1 video\(s\).*VIDEO_VOZ=google/);
  assert.match(pv.formatResultado(r), /Voz de Lion:/);
  assert.equal(fs.existsSync(bandeja.pending), false);
});

test('fila: pone la voz, deja el video con sus textos en la bandeja y no lo repite', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_PENDIENTES_DIR;
  fs.writeFileSync(path.join(dir, 'reel.mp4'), 'v');
  fs.writeFileSync(path.join(dir, 'reel.voz.json'), JSON.stringify(LINEAS));
  for (const [ext, txt] of [['txt', 'Texto'], ['gancho', 'Gancho'], ['redes', 'instagram,tiktok'], ['prueba', 'MANUAL']]) fs.writeFileSync(path.join(dir, `reel.${ext}`), txt);
  fs.writeFileSync(path.join(dir, 'malo.mp4'), 'v');
  fs.writeFileSync(path.join(dir, 'malo.voz.json'), '{no');
  const deps = { env, bandeja, voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], 'con voz'), probe: async () => 6 };
  const r = await pv.procesarFila({ voz: 'google' }, deps);
  assert.equal(r.success, false, 'uno de los dos falló');
  assert.deepEqual(r.data.hechos.map((h) => h.nombre), ['reel.mp4']);
  assert.deepEqual(r.data.errores.map((e) => e.nombre), ['malo.mp4']);
  for (const f of ['reel.mp4', 'reel.txt', 'reel.gancho', 'reel.redes', 'reel.prueba']) assert.ok(fs.existsSync(path.join(bandeja.pending, f)), f);
  assert.equal(fs.readFileSync(path.join(bandeja.pending, 'reel.mp4'), 'utf8'), 'con voz');
  const texto = pv.formatResultado(r);
  assert.match(texto, /✅ reel\.mp4/); assert.match(texto, /⚠️ La frase 2/); assert.match(texto, /❌ malo\.mp4: El \.voz\.json no es un JSON válido/);
  assert.equal(JSON.parse(fs.readFileSync(env.VOZ_HECHOS_FILE, 'utf8'))['reel.mp4'].voz, 'google');
  assert.deepEqual(pv.pendientes({ env }).map((p) => p.nombre), ['malo.mp4'], 'el reel ya hecho no se repite');
});

test('versión corregida: si cambia el .version, el video se repite una vez y reemplaza al anterior', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_CONTENIDO_DIR;
  fs.writeFileSync(path.join(dir, 'silla.mp4'), 'v'); fs.writeFileSync(path.join(dir, 'silla.voz.json'), JSON.stringify(LINEAS));
  let vez = 0;
  const deps = { env, bandeja, suena: async () => true, voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], a[a.length - 1].endsWith('.mp4') ? `con voz ${++vez}` : 'voz'), probe: async () => 6 };
  const correr = () => pv.procesarFila({ voz: 'google' }, deps);
  await correr();
  assert.match((await correr()).mensaje, /No hay videos/, 'sin cambios no se repite');
  fs.writeFileSync(path.join(dir, 'silla.version'), '2\n');
  assert.deepEqual((await correr()).data.hechos.map((h) => h.nombre), ['silla.mp4']);
  assert.equal(fs.readFileSync(path.join(bandeja.pending, 'silla.mp4'), 'utf8'), 'con voz 2', 'la nueva queda en lugar de la vieja');
  assert.match((await correr()).mensaje, /No hay videos/, 'la versión 2 tampoco se repite');
  fs.mkdirSync(bandeja.done, { recursive: true }); fs.writeFileSync(path.join(bandeja.done, 'silla.mp4'), 'publicado');
  fs.writeFileSync(path.join(dir, 'silla.version'), '3');
  assert.match((await correr()).mensaje, /No hay videos/, 'lo ya publicado no se repite solo');
});

test('la fila mira data/voz/pendientes y contenido/voz por defecto', () => {
  const [a, b] = pv.filas({});
  assert.match(a, /data[\\/]voz[\\/]pendientes$/);
  assert.match(b, /contenido[\\/]voz$/);
  assert.match(pv.registroHechos({}), /data[\\/]voz[\\/]hechos\.json$/);
});

test('el reel de Meta, versión 2 (ADR-056): gancho que se mueve, cabe a 4 sílabas por segundo, enseña sin vender y vuelve a la fila', () => {
  const raiz = path.join(__dirname, '..', '..');
  const leer = (ext) => fs.readFileSync(deVideo(`reel-meta-lion.${ext}`), 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  // La voz lee "3" en palabras y "WhatsApp" como "guasap": se cuentan así.
  const silabas = (t) => (t.toLowerCase().replace(/\b3\b/g, 'tres').replace(/whatsapp/g, 'guasap')
    .replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const guion = fs.readFileSync(path.join(raiz, 'tools', 'reel-meta', 'guion.py'), 'utf8');
  const dur = Number(guion.match(/^DUR = ([\d.]+)/m)[1]);
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), dur);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  const dibujo = [...guion.matchAll(/^\s+\([\d.]+, [\d.]+, "(.+)"\),$/gm)].map((m) => m[1]);
  assert.deepEqual(lineas.map((l) => l.voz), dibujo, 'la voz dice lo mismo que los subtítulos');
  assert.ok(silabas(lineas[0].voz) / 4 <= 2.5 && lineas[0].voz.split(/\s+/).length <= 6, 'el gancho se dice en menos de 2,5 s');
  assert.match(lineas.at(-1).voz, /^Comenta GUÍA y te mando los 3 mensajes/, 'cierre del kit de videos');
  assert.match(leer('txt'), /Comenta GUÍA/);
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho'), leer('txt')].join(' '), /\$|precio|oferta|cupos/i);
  assert.equal(leer('prueba').trim(), 'MANUAL');
  assert.equal(leer('redes').trim(), 'instagram,tiktok,youtube');
  assert.equal(leer('version').trim(), '2', 'versión nueva: la fila le pone la voz otra vez y Jarvis la manda');
});

test('el reel de Navidad (Lion con gorro) viaja en contenido/voz con Facebook y sin estado del 313', () => {
  const dir = path.join(__dirname, '..', '..', 'contenido', 'voz');
  const lineas = pv.leerLineas(fs.readFileSync(path.join(dir, 'navidad-24-gorro.voz.json'), 'utf8'));
  assert.equal(lineas.length, 5);
  assert.equal(lineas[0].inicio, 0);
  assert.ok(lineas[lineas.length - 1].fin <= 24, 'la voz no pasa del final del video (23,9 s)');
  for (const l of lineas) assert.ok(pv.tempoPara(l.voz.split(/\s+/).length / 2.7, l.inicio, l.fin).tempo <= 1.35, `"${l.voz}" cabe en su tramo`);
  assert.equal(fs.readFileSync(path.join(dir, 'navidad-24-gorro.prueba'), 'utf8').trim(), 'MANUAL');
  const redes = fs.readFileSync(path.join(dir, 'navidad-24-gorro.redes'), 'utf8').trim().split(',');
  assert.deepEqual(redes, ['instagram', 'tiktok', 'youtube', 'facebook'], 'Johan escogió Facebook (sale público); el 313 no lo pidió');
  assert.match(fs.readFileSync(path.join(dir, 'navidad-24-gorro.txt'), 'utf8'), /Comenta GUÍA/);
});

test('Jarvis te manda dos mensajes en orden: el video sin pie y luego solo la descripción con hashtags', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_CONTENIDO_DIR;
  fs.writeFileSync(path.join(dir, 'reel.mp4'), 'v');
  fs.writeFileSync(path.join(dir, 'reel.voz.json'), JSON.stringify(LINEAS));
  fs.writeFileSync(path.join(dir, 'reel.gancho'), 'Son las 9 p. m.');
  fs.writeFileSync(path.join(dir, 'reel.txt'), 'Comenta GUÍA\n\n#citas #whatsappbusiness\n');
  fs.writeFileSync(path.join(dir, 'otro.mp4'), 'v');
  fs.writeFileSync(path.join(dir, 'otro.voz.json'), JSON.stringify(LINEAS));
  fs.writeFileSync(path.join(dir, 'otro.txt'), 'Texto del otro #lion');
  const orden = [];
  const enviarVideo = async (v) => { orden.push(['video', path.basename(v.archivo), v.caption]); return v.archivo.endsWith('otro.mp4') ? { success: false, error: 'Telegram respondió 500' } : { success: true }; };
  const enviarTexto = async (t) => { orden.push(['texto', t]); return { success: true }; };
  const pausas = [];
  const deps = { env, bandeja, enviarVideo, enviarTexto, esperar: async (ms) => pausas.push(ms), voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], 'con voz'), probe: async () => 6 };
  const r = await pv.procesarFila({ voz: 'google' }, deps);
  assert.equal(r.success, true);
  assert.deepEqual(orden, [
    ['video', 'otro.mp4', ''], ['video', 'otro.mp4', ''], ['video', 'otro.mp4', ''], ['texto', 'Texto del otro #lion'],
    ['video', 'reel.mp4', ''], ['texto', 'Comenta GUÍA\n\n#citas #whatsappbusiness']
  ], 'video primero y sin pie; la descripción sola después, aunque el video falle');
  assert.deepEqual(pausas, [4000, 10000], 'el video que falla se intenta 3 veces');
  for (const [tipo, t] of orden.filter((x) => x[0] === 'texto')) assert.doesNotMatch(t, /🎙|🎬|Texto para pegar|⚠️|Con la voz/, `${tipo}: sin títulos ni notas`);
  const texto = pv.formatResultado(r);
  assert.match(texto, /✅ reel\.mp4: con voz\. Te mandé el archivo/);
  assert.match(texto, /✅ otro\.mp4: con voz y en tu bandeja/);
  assert.match(texto, /⚠️ No te pude mandar el archivo: Telegram respondió 500 \(3 intentos\)/);
  assert.match(texto, /📝 Te mandé aparte la descripción con los hashtags/);
});

test('sin .txt no se manda texto, y si la descripción no llega se avisa en el resumen', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_CONTENIDO_DIR;
  for (const n of ['a', 'b']) { fs.writeFileSync(path.join(dir, `${n}.mp4`), 'v'); fs.writeFileSync(path.join(dir, `${n}.voz.json`), JSON.stringify(LINEAS)); }
  fs.writeFileSync(path.join(dir, 'b.txt'), 'Desc de b');
  const textos = [];
  const enviarTexto = async (t) => { textos.push(t); return { success: false, error: 'muy largo' }; };
  const r = await pv.procesarFila({ voz: 'google' }, { env, bandeja, enviarVideo: async () => ({ success: true }), enviarTexto, esperar: async () => {}, voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], 'con voz'), probe: async () => 6 });
  assert.deepEqual(textos, ['Desc de b', 'Desc de b', 'Desc de b'], 'a no tiene .txt: no manda texto');
  assert.equal(r.data.hechos.find((h) => h.nombre === 'a.mp4').envio.texto, undefined);
  assert.match(pv.formatResultado(r), /⚠️ No te pude mandar la descripción: muy largo \(3 intentos\)/);
  assert.equal(pv.textoParaPegar({ dir, stem: 'b' }, fs), 'Desc de b');
});

test('un video de más de 50 MB no se manda por Telegram (queda en la bandeja) y un error no tumba la fila', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_CONTENIDO_DIR;
  for (const n of ['grande', 'roto']) {
    fs.writeFileSync(path.join(dir, `${n}.mp4`), 'v');
    fs.writeFileSync(path.join(dir, `${n}.voz.json`), JSON.stringify(LINEAS));
  }
  const enviados = [];
  const enviarVideo = async (v) => { enviados.push(v); throw new Error('sin red'); };
  const run = async (a) => {
    const salida = a[a.length - 1];
    fs.writeFileSync(salida, 'con voz');
    if (salida.endsWith('grande.mp4')) fs.truncateSync(salida, (pv.MAX_TELEGRAM_MB + 1) * 1024 * 1024);
  };
  const r = await pv.procesarFila({ voz: 'google' }, { env, bandeja, enviarVideo, esperar: async () => {}, voice: vozFalsa(), run, probe: async () => 6 });
  assert.equal(r.success, true);
  assert.deepEqual(enviados.map((e) => path.basename(e.archivo)), ['roto.mp4', 'roto.mp4', 'roto.mp4'], 'el grande ni se intenta');
  const texto = pv.formatResultado(r);
  assert.match(texto, /grande\.mp4[\s\S]*pesa 50\.0 MB y Telegram recibe hasta 50 MB/);
  assert.match(texto, /roto\.mp4[\s\S]*No te pude mandar el archivo: sin red/);
});

for (const carpeta of ['voz', 'proximos']) test(`todos los videos de contenido/${carpeta} están completos, caben en su tramo y no muestran precio ni oferta`, () => {
  const { silabas } = require('../../services/video/lion3d');
  const { REDES_VALIDAS } = require('../../services/publisher/queue');
  const dir = path.join(__dirname, '..', '..', 'contenido', carpeta);
  const videos = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4')).map((f) => f.replace(/\.mp4$/, ''));
  if (carpeta === 'voz') assert.ok(videos.length >= 10, `hay ${videos.length} videos`);
  for (const v of videos) {
    for (const ext of ['voz.json', 'txt', 'gancho', 'redes', 'prueba']) assert.ok(fs.existsSync(path.join(dir, `${v}.${ext}`)), `${v}.${ext}`);
    const lineas = pv.leerLineas(fs.readFileSync(path.join(dir, `${v}.voz.json`), 'utf8'));
    for (let i = 1; i < lineas.length; i++) assert.ok(lineas[i].inicio >= lineas[i - 1].fin, `${v}: la frase ${i + 1} no se monta en la anterior`);
    // Voz de Lion (Google, español), medida en Oracle el 24 dic: unas 4 sílabas por segundo contando sus silencios;
    // aquí se le quitan 0,3 s de silencio por frase. Con eso ninguna frase se corre más de 0,7 s ni se pasa del final.
    const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => Math.max(0.4, silabas(l.voz).length / 4 - 0.3)), lineas.at(-1).fin + 0.6);
    plan.forEach((p, i) => assert.ok(p.corrida <= 0.7, `${v}: "${lineas[i].voz}" entra ${p.corrida} s tarde`));
    assert.equal(pasaDelFinal, 0, `${v}: la voz no se pasa del final`);
    const redes = fs.readFileSync(path.join(dir, `${v}.redes`), 'utf8').trim().split(',');
    assert.ok(redes.every((r) => REDES_VALIDAS.includes(r)), `${v}: redes válidas`);
    assert.equal(fs.readFileSync(path.join(dir, `${v}.prueba`), 'utf8').trim(), 'MANUAL', `${v}: Instagram como reel de prueba`);
    const textos = [fs.readFileSync(path.join(dir, `${v}.txt`), 'utf8'), fs.readFileSync(path.join(dir, `${v}.gancho`), 'utf8'), ...lineas.map((l) => l.voz)].join('\n');
    assert.doesNotMatch(textos, /\$\s?\d|\d+\s?(mil|pesos|usd|cop)\b|gratis|oferta|descuento|promoci[oó]n/i, `${v}: sin precio ni oferta`);
  }
});

test('repetir: los que perdieron su música vuelven solos una vez; mudos y publicados no; por nombre, el que pidas', async () => {
  const { env, bandeja } = entorno();
  const dir = env.VOZ_CONTENIDO_DIR;
  const nombres = ['conmusica', 'mudo', 'publicado', 'nuevo'];
  for (const n of nombres) {
    fs.writeFileSync(path.join(dir, `${n}.mp4`), 'v');
    fs.writeFileSync(path.join(dir, `${n}.voz.json`), JSON.stringify(LINEAS));
  }
  fs.mkdirSync(bandeja.done, { recursive: true }); fs.writeFileSync(path.join(bandeja.done, 'publicado.mp4'), 'v');
  const viejo = { fecha: '2026-12-24', voz: 'google' };
  fs.writeFileSync(env.VOZ_HECHOS_FILE, JSON.stringify({ 'conmusica.mp4': viejo, 'mudo.mp4': viejo, 'publicado.mp4': viejo, 'borrado.mp4': viejo, 'nuevo.mp4': { ...viejo, fondo: true } }));
  const medidos = [];
  const deps = { env, bandeja, voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], 'con voz'), probe: async () => 6,
    suena: async (f) => { medidos.push(path.basename(f)); return !f.endsWith('mudo.mp4'); } };
  const r = await pv.procesarFila({ voz: 'google' }, deps);
  assert.deepEqual(r.data.hechos.map((h) => [h.nombre, h.fondo, h.repetido]), [['conmusica.mp4', true, true]]);
  assert.match(pv.formatResultado(r), /conmusica\.mp4[\s\S]*versión nueva[\s\S]*música quedó bajita/);
  const hechos = JSON.parse(fs.readFileSync(env.VOZ_HECHOS_FILE, 'utf8'));
  assert.equal(hechos['mudo.mp4'].fondo, false); assert.equal(hechos['publicado.mp4'].fondo, false);

  medidos.length = 0;
  assert.match((await pv.procesarFila({ voz: 'google' }, deps)).mensaje, /No hay videos/);
  assert.deepEqual(medidos, [], 'la siguiente corrida ya no mide ni repite');

  const uno = await pv.procesarFila({ voz: 'google', rehacer: 'mudo.mp4, noexiste' }, deps);
  assert.deepEqual(uno.data.hechos.map((h) => [h.nombre, h.fondo]), [['mudo.mp4', false]]);
  const todos = await pv.procesarFila({ voz: 'google', rehacer: 'todos' }, deps);
  assert.equal(todos.data.hechos.length, 4);
});

test('repetir sin nada pendiente: anota los mudos viejos aunque la fila esté vacía', async () => {
  const { env, bandeja } = entorno();
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'mudo.mp4'), 'v');
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'mudo.voz.json'), JSON.stringify(LINEAS));
  fs.writeFileSync(env.VOZ_HECHOS_FILE, JSON.stringify({ 'mudo.mp4': { voz: 'google' } }));
  const r = await pv.procesarFila({ voz: 'google' }, { env, bandeja, suena: async () => false });
  assert.match(r.mensaje, /No hay videos/);
  assert.equal(JSON.parse(fs.readFileSync(env.VOZ_HECHOS_FILE, 'utf8'))['mudo.mp4'].fondo, false);
});

test('si Telegram falla una vez ("fetch failed"), el segundo intento lo manda', async () => {
  const { env, bandeja } = entorno();
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'nav.mp4'), 'v');
  fs.writeFileSync(path.join(env.VOZ_CONTENIDO_DIR, 'nav.voz.json'), JSON.stringify(LINEAS));
  let veces = 0;
  const enviarVideo = async () => { veces += 1; if (veces === 1) throw new Error('fetch failed'); return { success: true }; };
  const r = await pv.procesarFila({ voz: 'google' }, { env, bandeja, enviarVideo, esperar: async () => {}, voice: vozFalsa(), run: async (a) => fs.writeFileSync(a[a.length - 1], 'con voz'), probe: async () => 6 });
  assert.equal(veces, 2);
  assert.deepEqual(r.data.hechos[0].envio, { success: true, intentos: 2 });
  assert.match(pv.formatResultado(r), /nav\.mp4: con voz\. Te mandé el archivo/);
});

test('la Navidad del gorro tiene versión nueva para que Jarvis te mande el archivo', () => {
  const v = fs.readFileSync(path.join(__dirname, '..', '..', 'contenido', 'voz', 'navidad-24-gorro.version'), 'utf8').trim();
  assert.equal(v, '2');
});

test('programarFrases: nunca suenan dos frases a la vez, aunque la voz sea más larga que su tramo', () => {
  const lineas = [{ inicio: 0.2, fin: 1.4, voz: 'a' }, { inicio: 1.6, fin: 3.5, voz: 'b' }, { inicio: 3.8, fin: 6, voz: 'c' }, { inicio: 6.3, fin: 7.7, voz: 'd' }];
  for (const durs of [[1, 1, 1, 1], [1.7, 2.6, 2.4, 1.9], [3, 3, 3, 3], [0.4, 4, 0.3, 2]]) {
    const { plan } = pv.programarFrases(lineas, durs, 8.5);
    for (let i = 1; i < plan.length; i++) {
      assert.ok(plan[i].inicio >= plan[i - 1].fin + pv.AIRE - 1e-6, `con ${durs}: la frase ${i + 1} empieza cuando ya terminó la anterior`);
    }
    plan.forEach((p, i) => {
      assert.ok(p.tempo >= 1 && p.tempo <= pv.TEMPO_MAX);
      assert.ok(Math.abs(p.fin - (p.inicio + durs[i] / p.tempo)) < 0.002, 'el fin es lo que de verdad dura');
      assert.ok(p.inicio >= lineas[i].inicio, 'nunca entra antes de su momento');
    });
  }
});

test('programarFrases: usa el silencio hasta la siguiente frase antes de acelerar, y solo corre lo necesario', () => {
  const lineas = [{ inicio: 0, fin: 1, voz: 'a' }, { inicio: 1.5, fin: 3, voz: 'b' }];
  const holgado = pv.programarFrases(lineas, [1.3, 1], 4);
  assert.equal(holgado.plan[0].tempo, 1, 'cabe en su tramo más el silencio: no se acelera');
  assert.equal(holgado.plan[1].inicio, 1.5, 'la siguiente entra a su hora');
  const apretado = pv.programarFrases(lineas, [2.5, 1], 4);
  assert.equal(apretado.plan[0].tempo, pv.TEMPO_MAX);
  assert.equal(apretado.plan[0].rapida, true);
  assert.ok(apretado.plan[1].corrida > 0.3, 'la segunda espera a que termine la primera');
  assert.equal(apretado.pasaDelFinal, 0);
  assert.ok(pv.programarFrases([{ inicio: 0, fin: 1, voz: 'a' }], [3], 1.2).pasaDelFinal > 0, 'avisa si se pasa del video');
});

test('poner voz: quita el silencio de la voz de Google y la programa sin montarse', async () => {
  const llamadas = [];
  const run = async (a) => { llamadas.push(a); };
  // Voz real simulada: cada audio de Google dura 3 s con silencio; ya recortado dura 2 s (la 2.ª frase, 2,8 s).
  const voice = async ({ texto, dir }) => ({ path: path.join(dir, 'voz.mp3'), durationS: 3, voz: 'google', texto });
  const probe = async (f) => (f === 'v.mp4' ? 7 : (f.includes('f02') ? 2.8 : 2));
  const lineas = [{ inicio: 0, fin: 1.5, voz: 'una frase' }, { inicio: 1.6, fin: 3, voz: 'otra frase' }, { inicio: 5, fin: 6.5, voz: 'la última' }];
  const fs2 = { mkdtempSync: () => '/tmp/x', mkdirSync: () => {} };
  const r = await pv.ponerVozAVideo({ video: 'v.mp4', lineas, salida: 'out.mp4', voz: 'google' }, { fs: fs2, voice, run, probe, suena: async () => false });
  const recortes = llamadas.filter((a) => a.join(' ').includes('silenceremove'));
  assert.equal(recortes.length, 3, 'un recorte por frase');
  assert.match(recortes[0].join(' '), /silenceremove=start_periods=1:start_threshold=-45dB.*areverse.*silenceremove/);
  const mezcla = llamadas.at(-1);
  const filtro = mezcla[mezcla.indexOf('-filter_complex') + 1];
  assert.ok(mezcla.includes('/tmp/x/f01/voz-recortada.wav'), 'mezcla la voz recortada');
  assert.match(filtro, /\[1:a\]atempo=1\.316,adelay=80\|80/, 'la 1.ª usa su tramo más el silencio y acelera lo justo');
  assert.match(filtro, /\[2:a\]atempo=1,adelay=1680\|1680/, 'la 2.ª entra a su hora y le sobra el silencio de después');
  assert.match(filtro, /\[3:a\]atempo=1\.042,adelay=5080\|5080/, 'la última puede usar hasta el final del video');
  assert.deepEqual(r.avisos, []);
});

test('recortar silencio: la voz simulada no se toca y si FFmpeg falla queda el audio original', async () => {
  const sim = { path: 'a.aac', durationS: 2, voz: 'simulada' };
  assert.equal(await pv.recortarSilencio(sim, '/tmp', { run: async () => { throw new Error('no'); } }), sim);
  const g = { path: 'a.mp3', durationS: 2, voz: 'google' };
  assert.equal(await pv.recortarSilencio(g, '/tmp', { run: async () => { throw new Error('no'); }, probe: async () => 1 }), g);
  assert.equal(await pv.recortarSilencio(g, '/tmp', { run: async () => {}, probe: async () => 0.1 }), g, 'si casi no queda audio, usa el original');
  assert.deepEqual(await pv.recortarSilencio(g, '/tmp', { run: async () => {}, probe: async () => 1.4 }), { ...g, path: '/tmp/voz-recortada.wav', durationS: 1.4 });
});

test('los videos corregidos el 25 dic tienen versión nueva para que Jarvis los rehaga y te los mande', () => {
  const dir = path.join(__dirname, '..', '..', 'contenido', 'voz');
  const version = (n) => fs.readFileSync(deVideo(`${n}.version`), 'utf8').trim();
  for (const n of ['navidad-24-movimiento', 'tres-trucos-whatsapp', 'tiza-llego-tarde', 'lion3d-mensaje-ausencia', 'citas-9pm', 'pedidos-hora-pico']) assert.equal(version(n), '2', n);
  assert.equal(version('lion3d-silla-vacia'), '3');
});

test('Año Nuevo aprobado (28 dic): versión 3 para que Jarvis te lo mande con voz y con el texto del regalo', () => {
  const dir = path.join(__dirname, '..', '..', 'contenido', 'voz');
  assert.equal(fs.readFileSync(path.join(dir, 'ano-nuevo-31.version'), 'utf8').trim(), '3');
  const texto = fs.readFileSync(path.join(dir, 'ano-nuevo-31.txt'), 'utf8');
  assert.match(texto, /Comenta GUÍA y te mando los 3 mensajes/);
  assert.doesNotMatch(texto, /\$\s?\d|precio|descuento|oferta/i);
  const redes = fs.readFileSync(path.join(dir, 'ano-nuevo-31.redes'), 'utf8').trim().split(',');
  assert.deepEqual(redes, ['instagram', 'tiktok', 'youtube'], 'sin Facebook: allá sale en público');
});

test('el reel de la oveja (ADR-047): hablado a 4 sílabas por segundo no se monta, dice de dónde sale el dato y lo sube Johan', () => {
  const base = baseDeVideo('lion-oveja-tres-segundos');
  const leer = (ext) => fs.readFileSync(`${base}.${ext}`, 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const silabas = (t) => (t.toLowerCase().replace(/whatsapp/g, 'guasap').replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), 50.6);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) {
    assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  }
  assert.match(leer('txt'), /Altmann, Trafton y Hambrick \(2014\).*estudiantes.*no en un salón/, 'el dato no se presenta como de salones');
  assert.equal(leer('prueba').trim(), 'MANUAL');
});

test('lo que Jarvis manda para pegar nunca empieza con 🎙 ni 🎬, ni trae notas para Johan', () => {
  const dir = path.join(__dirname, '..', '..', 'contenido', 'voz');
  const NOTA = /^\s*(🎙|🎬)|Texto para pegar|Con la voz de Lion|⚠️|Dale ✅/u;
  const textos = fs.readdirSync(dir).filter((f) => f.endsWith('.txt'));
  assert.ok(textos.length >= 10);
  for (const f of textos) {
    const p = { dir, stem: f.replace(/\.txt$/, '') };
    assert.doesNotMatch(pv.textoParaPegar(p, fs), NOTA, `${f}: es solo la descripción con hashtags`);
  }
  // Y lo que se manda de verdad es exactamente ese texto (sin títulos agregados).
  const p = { dir, stem: 'tiza-llego-tarde' };
  assert.equal(pv.textoParaPegar(p, fs), fs.readFileSync(path.join(dir, 'tiza-llego-tarde.txt'), 'utf8').trim());
});

test('los reels de citas cierran regalando los 3 mensajes, y el regalo existe listo para mandar', () => {
  const dir = path.join(__dirname, '..', '..', 'contenido');
  const CIERRE = 'te mando los 3 mensajes que uso para que no te dejen plantado en una cita';
  for (const n of ['citas-9pm', 'ano-nuevo-31', 'tiza-llego-tarde', 'lion-oveja-tres-segundos', 'tiza-en-visto', 'tiza-once-noche', 'tiza-pausa', 'tiza-por-escrito', 'tiza-diez-minutos']) {
    assert.ok(fs.readFileSync(deVideo(`${n}.txt`), 'utf8').includes(CIERRE), `${n}: cierre con el regalo`);
  }
  const regalo = fs.readFileSync(path.join(dir, 'regalos', 'tres-mensajes-citas.txt'), 'utf8');
  assert.equal((regalo.match(/^\d\. /gm) || []).length, 3, 'trae los 3 mensajes');
  assert.match(regalo, /Te espero el jueves a las 3:00 p\. m\./);
  assert.match(regalo, /¿Te la dejo lista o prefieres cambiarla\?/);
  assert.match(regalo, /Tengo libre mañana a las 10 o el sábado a las 2/);
  assert.doesNotMatch(regalo, /\$|precio|gratis|oferta|descuento/i, 'sin precio ni oferta');
  assert.ok(fs.statSync(path.join(dir, 'regalos', 'tres-mensajes-citas.jpg')).size > 10000, 'la lámina va con el mensaje');
});

test('el reel del día 1 (ADR-050): a 4 sílabas por segundo no se monta, no habla de IA y cierra con el regalo', () => {
  const base = baseDeVideo('lion-dia-1');
  const leer = (ext) => fs.readFileSync(`${base}.${ext}`, 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const { frasesVoz, silabas, DUR } = require('../../tools/dia1/guion');
  assert.deepEqual(lineas, frasesVoz(), 'la voz dice lo mismo que los subtítulos del dibujo');
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), DUR);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho')].join(' '), /\bIA\b|agente|chatbot|automatiza/i);
  assert.match(leer('txt'), /Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen plantado en una cita/);
});

test('el día 1 pedido por Johan (28 dic): versión 2 para que Jarvis te lo mande listo para publicar, sin precio y sin Facebook', () => {
  const base = baseDeVideo('lion-dia-1');
  const leer = (ext) => fs.readFileSync(`${base}.${ext}`, 'utf8');
  assert.equal(leer('version').trim(), '2');
  assert.doesNotMatch([leer('txt'), leer('voz.json')].join(' '), /\$\s?\d|precio|descuento|oferta/i);
  assert.deepEqual(leer('redes').trim().split(','), ['instagram', 'tiktok', 'youtube'], 'sin Facebook: allá sale en público');
  assert.equal(leer('prueba').trim(), 'MANUAL', 'en Instagram va como reel de prueba');
});

test('el reel "A mano vs con ayudante" (ADR-051): cabe a 4 sílabas por segundo, no habla de IA, sin precio y cierra con el regalo', () => {
  const base = baseDeVideo('lion-a-mano');
  const leer = (ext) => fs.readFileSync(`${base}.${ext}`, 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const { frasesVoz, silabas, DUR } = require('../../tools/amano/guion');
  assert.deepEqual(lineas, frasesVoz(), 'la voz dice lo mismo que los subtítulos del dibujo');
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), DUR);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  const todo = [...lineas.map((l) => l.voz), leer('gancho'), leer('txt')].join(' ');
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho')].join(' '), /\bIA\b|agente|chatbot|automatiza/i);
  assert.doesNotMatch(todo, /\$|precio|gratis|oferta|descuento|cupo/i, 'sin precio ni oferta');
  assert.match(lineas.map((l) => l.voz).join(' '), /noventa y seis mensajes en una semana/, 'el único número es el del informe del estudio (pruebaSocial)');
  assert.equal(leer('prueba').trim(), 'MANUAL');
  assert.equal(leer('version').trim(), '2', 'la versión 2 (gancho nuevo) se vuelve a mandar aunque la 1 ya esté en hechos.json');
  assert.match(lineas[0].voz, /^Mientras pintabas/, 'abre con el gancho del kit: máximo 4 palabras en el primer cuadro');
  assert.match(leer('txt'), /Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen plantado en una cita/);
});

test('el reel "¿A qué hora te queda bien?" (ADR-052): cabe a 4 sílabas por segundo, el 9 y el 3 se pueden contar y cierra con el regalo', () => {
  const raiz = path.join(__dirname, '..', '..');
  const leer = (ext) => fs.readFileSync(deVideo(`lion-a-que-hora.${ext}`), 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const silabas = (t) => (t.toLowerCase().replace(/whatsapp/g, 'guasap').replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const guion = fs.readFileSync(path.join(raiz, 'tools', 'dos-horas', 'guion.py'), 'utf8');
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), Number(guion.match(/^DUR=([\d.]+)/m)[1]));
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  // La voz dice lo mismo que los subtítulos del dibujo.
  const dibujo = [...guion.matchAll(/^\([\d.]+,[\d.]+,"(.+)"\),$/gm)].map((m) => m[1].replace(/\*/g, '').replace(/[-|]/g, ' ').replace(/\s+/g, ' ').trim());
  assert.deepEqual(lineas.map((l) => l.voz), dibujo);
  // "Nueve mensajes" y "tres mensajes" son los chats que se ven, no una cifra inventada.
  const escenas = fs.readFileSync(path.join(raiz, 'tools', 'dos-horas', 'escenas.py'), 'utf8');
  const cuantos = (nombre) => (escenas.match(new RegExp(`^${nombre}=(.+)$`, 'm'))[1].match(/\(-?\d,/g) || []).length;
  assert.deepEqual([cuantos('MS'), cuantos('CORTOS'), cuantos('TRES')], [9, 9, 3]);
  assert.match(leer('txt'), /En el ejemplo del video/);
  assert.match(leer('txt'), /Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen plantado en una cita/);
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho'), leer('txt')].join(' '), /\bIA\b|agente|chatbot|automatiza|\$|precio|oferta/i);
  assert.equal(leer('prueba').trim(), 'MANUAL');
});

test('el reel "Te escribió a las 9:47" (28 dic): cabe en su tramo, la voz dice lo del dibujo y enseña sin vender', () => {
  const raiz = path.join(__dirname, '..', '..');
  const leer = (ext) => fs.readFileSync(deVideo(`lion-9-47.${ext}`), 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  // La voz lee "9:47" y "8" en palabras: se cuentan así.
  const silabas = (t) => (t.toLowerCase().replace(/9:47/g, 'nueve cuarenta y siete').replace(/\b8\b/g, 'ocho')
    .replace(/whatsapp/g, 'guasap').replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const guion = fs.readFileSync(path.join(raiz, 'tools', 'nueve-47', 'guion.py'), 'utf8');
  const dur = Number(guion.match(/^DUR = ([\d.]+)/m)[1]);
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), dur);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  const dibujo = [...guion.matchAll(/^\s+\([\d.]+, [\d.]+, "(.+)"\),$/gm)].map((m) => m[1]);
  assert.deepEqual(lineas.map((l) => l.voz), dibujo);
  assert.match(lineas[0].voz, /^Te escribió a las 9:47/, 'el gancho es lo primero que se oye');
  assert.match(leer('txt'), /Respuestas rápidas/);
  assert.match(leer('txt'), /Comenta GUÍA/);
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho'), leer('txt')].join(' '), /\$|precio|oferta|cupos/i);
  assert.equal(leer('prueba').trim(), 'MANUAL');
  assert.equal(leer('redes').trim(), 'instagram,tiktok,youtube');
});

test('el reel "Sip, ahí estaré" (ADR-054, serie IA para tu negocio de citas): cabe a 4 sílabas por segundo, abre con el problema y deja la IA para después', () => {
  const raiz = path.join(__dirname, '..', '..');
  const leer = (ext) => fs.readFileSync(deVideo(`lion-sip-ahi-estare.${ext}`), 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const silabas = (t) => (t.toLowerCase().replace(/whatsapp/g, 'guasap').replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const guion = fs.readFileSync(path.join(raiz, 'tools', 'sip-ahi-estare', 'guion.py'), 'utf8');
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), Number(guion.match(/^DUR=([\d.]+)/m)[1]));
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  // La voz dice lo mismo que los subtítulos del dibujo.
  const dibujo = [...guion.matchAll(/^\([\d.]+,[\d.]+,"(.+)"\),$/gm)].map((m) => m[1].replace(/\*/g, '').replace(/[-|]/g, ' ').replace(/\s+/g, ' ').trim());
  assert.deepEqual(lineas.map((l) => l.voz), dibujo);
  // Regla 1 del kit (ADR-055): el gancho abre con 4 palabras; la palabra IA no sale en la primera mitad (avatar-citas.md).
  assert.equal(lineas[0].voz, 'Tu clienta dijo sí…');
  assert.ok(lineas[0].voz.split(' ').length <= 4);
  const mitad = lineas.filter((l) => l.inicio < 20);
  assert.doesNotMatch(mitad.map((l) => l.voz).join(' '), /\bIA\b|agente|chatbot|automatiza/i);
  assert.match(leer('txt'), /Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen plantado en una cita/);
  assert.doesNotMatch([...lineas.map((l) => l.voz), leer('gancho'), leer('txt')].join(' '), /\$|precio|oferta|gratis|descuento/i);
  assert.equal(leer('redes').trim(), 'instagram,tiktok,youtube');
  assert.equal(leer('prueba').trim(), 'MANUAL');
});

test('el reel "Mami, ¿jugamos?" (profe de pilates, cap. 1): cabe a 4 sílabas por segundo, sin IA ni precio, con gancho de 2 palabras y la marca', () => {
  const base = baseDeVideo('lion-jugamos');
  const leer = (ext) => fs.readFileSync(`${base}.${ext}`, 'utf8');
  const lineas = pv.leerLineas(leer('voz.json'));
  const { frasesVoz, silabas, DUR } = require('../../tools/jugamos/guion');
  assert.deepEqual(lineas, frasesVoz(), 'la voz dice lo mismo que los subtítulos del dibujo');
  const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => l.voz.split(/\s+/).reduce((a, w) => a + silabas(w), 0) / 4), DUR);
  assert.equal(pasaDelFinal, 0);
  for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `la frase ${i + 1} no cabe: ${lineas[i].voz}`);
  const voz = lineas.map((l) => l.voz).join(' ');
  assert.doesNotMatch([voz, leer('gancho')].join(' '), /\bIA\b|agente|chatbot|automatiza/i, 'el avatar pide "ayudante", no "agente"');
  assert.doesNotMatch([voz, leer('gancho'), leer('txt')].join(' '), /\$|precio|gratis|oferta|descuento/i, 'sin precio ni oferta');
  assert.match(leer('gancho'), /^Mami, ¿jugamos\?/, 'el gancho del primer cuadro: 2 palabras');
  assert.match(voz, /Él cuida tu agenda\. Tú, a los tuyos\./, 'la marca emocional');
  assert.match(leer('txt'), /Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen plantado en una cita/);
  assert.doesNotMatch([voz, leer('txt')].join(' '), /\bBri\b|Brigitte|noventa y seis/i, 'personajes inventados: sin nombres ni cifras del estudio real');
  assert.equal(leer('prueba').trim(), 'MANUAL');
  assert.deepEqual(leer('redes').trim().split(','), ['instagram', 'tiktok', 'youtube']);
});

test('los 5 educativos en tiza (29 dic): formato de "Llegó 30", menos de 25 s, la voz cabe y el gancho es lo primero que se oye', () => {
  const raiz = path.join(__dirname, '..', '..');
  const silabas = (t) => (t.toLowerCase().replace(/whatsapp/g, 'guasap').replace(/([gq])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóú]+/g) || []).length;
  const reels = { 'en-visto': 'en_visto', 'once-noche': 'once_noche', pausa: 'pausa', 'por-escrito': 'por_escrito', 'diez-minutos': 'diez_minutos' };
  const kit = fs.readFileSync(path.join(raiz, 'docs', 'marca', 'kit-de-videos.md'), 'utf8');
  assert.match(kit, /## Lo que no se vuelve a hacer/, 'el kit guarda lo que no funcionó');
  for (const [reel, historia] of Object.entries(reels)) {
    const n = `tiza-${reel}`;
    const leer = (ext) => fs.readFileSync(path.join(raiz, 'contenido', 'voz', `${n}.${ext}`), 'utf8');
    const guion = fs.readFileSync(path.join(raiz, 'tools', 'tiza', 'historias', `${historia}.py`), 'utf8');
    // Duración del video = suma de LARGOS de su historia. Regla del kit (29 dic): los de más de 25 s no funcionaron.
    const dur = guion.match(/^LARGOS = \[([\d., ]+)\]/m)[1].split(',').reduce((a, b) => a + Number(b), 0);
    assert.ok(dur >= 18 && dur <= 25, `${n}: dura ${dur} s`);
    const lineas = pv.leerLineas(leer('voz.json'));
    const { plan, pasaDelFinal } = pv.programarFrases(lineas, lineas.map((l) => silabas(l.voz) / 4), dur);
    assert.equal(pasaDelFinal, 0, `${n}: la voz no se pasa del final`);
    for (const [i, p] of plan.entries()) assert.ok(!p.rapida && p.corrida <= 0.3, `${n}: la frase ${i + 1} no cabe: ${lineas[i].voz}`);
    const gancho = leer('gancho').trim().toLowerCase().replace(/11/, 'once').replace(/[¿?.]/g, '');
    assert.ok(lineas[0].voz.toLowerCase().replace(/[¿?.]/g, '').startsWith(gancho.slice(0, 12)), `${n}: la voz abre con el gancho`);
    assert.equal(lineas.at(-1).voz, 'Síguenos para aprender más y comenta CITAS.', `${n}: cierre de Johan del 29 dic`);
    assert.equal(leer('version').trim(), '2', `${n}: versión nueva para que Jarvis lo rehaga con el cierre nuevo`);
    assert.match(guion, /TEXTO_FIN/, `${n}: cierra con Lion y "Comenta CITAS"`);
    assert.match(guion, /leon\(/, `${n}: Lion sale en el video, no solo al final`);
    assert.ok(kit.includes(`\`${n}\``), `${n}: está en la tabla de ganchos del kit`);
    assert.equal(leer('prueba').trim(), 'MANUAL');
    assert.equal(leer('redes').trim(), 'instagram,tiktok,youtube');
  }
});
