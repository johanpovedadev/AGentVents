// Arma "A mano vs con ayudante": node render.js salida.mp4   (deja al lado salida.voz.json con las frases para la voz de Lion)
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DUR, cuando, frasesVoz } = require('./guion');
const PARTES = 8, FPS = 30, TOTAL = Math.round(DUR * FPS);

async function pedazo(i, ruta) {
  const { createCanvas, W, H } = require('../dia1/lib'), { cargar } = require('../dia1/personajes'), { cuadro } = require('./escenas');
  await cargar();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', `${FPS}`, '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-threads', '1', ruta], { stdio: ['pipe', 'inherit', 'inherit'] });
  const lienzo = createCanvas(W, H), c = lienzo.getContext('2d', { willReadFrequently: true });
  for (let k = Math.floor(i * TOTAL / PARTES); k < Math.floor((i + 1) * TOTAL / PARTES); k++) { cuadro(c, k / FPS); if (!ff.stdin.write(Buffer.from(lienzo.data()))) await once(ff.stdin, 'drain'); }
  ff.stdin.end(); const [codigo] = await once(ff, 'close'); process.exit(codigo);
}

async function todo(salida) {
  const { ESC } = require('./escenas'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'amano-'));
  const en = { cortes: ESC.slice(1).map((e) => e[0]), mano: cuando('mano') - 0.05, msgs: [0.02, 0.7, 1.4, 2.1], tres: cuando('tres horas') - 0.1, otro: cuando('otro lado') - 0.1, equivoco: cuando('equivoco') - 0.25, ayudante: cuando('ayudante') - 0.15, nueve: cuando('nueve') - 0.1, responde: cuando('responde') - 0.15, dos: cuando('dos horas') - 0.05, queda: cuando('queda') - 0.1, recuerda: cuando('recuerda') - 0.15, raro: cuando('raro') - 0.15, pasa: cuando('te lo pasa') - 0.05, noventa: cuando('noventa') - 0.1, semana: cuando('semana') - 0.2, escape: cuando('escape') - 0.3, pocos: cuando('pocos') - 0.15, guia: cuando('guía'), negocio: cuando('negocio', 1) };
  fs.writeFileSync(path.join(tmp, 't.json'), JSON.stringify({ dur: DUR, en })); execFileSync('python3', [path.join(__dirname, 'audio.py'), path.join(tmp, 't.json'), path.join(tmp, 'a.wav')], { stdio: 'inherit' });
  const cola = [...Array(PARTES).keys()], rutas = cola.map((i) => path.join(tmp, `${i}.mp4`));
  const obrero = async () => { while (cola.length) { const i = cola.shift(), [codigo] = await once(spawn(process.execPath, [__filename, '--pedazo', i, rutas[i]], { stdio: 'inherit' }), 'close'); if (codigo) throw new Error(`Falló el pedazo ${i}`); } };
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, obrero));
  fs.writeFileSync(path.join(tmp, 'l.txt'), rutas.map((r) => `file '${r}'\n`).join(''));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'l.txt'), '-i', path.join(tmp, 'a.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', salida]);
  fs.writeFileSync(salida.replace(/\.mp4$/, '.voz.json'), `[\n${frasesVoz().map((f) => `  ${JSON.stringify(f)}`).join(',\n')}\n]\n`);
  console.log('Listo:', salida);
}
if (process.argv[2] === '--pedazo') pedazo(+process.argv[3], process.argv[4]); else todo(path.resolve(process.argv[2] || 'salida.mp4'));
