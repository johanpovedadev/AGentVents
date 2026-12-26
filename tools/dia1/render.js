// Arma el reel completo: node render.js salida.mp4   (deja al lado salida.voz.json con las frases para la voz de Lion)
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DUR, cuando, frasesVoz } = require('./guion');
const PARTES = 8, FPS = 30, TOTAL = Math.round(DUR * FPS);

async function pedazo(i, ruta) {
  const { createCanvas, W, H } = require('./lib'), { cargar } = require('./personajes'), { cuadro } = require('./escenas');
  await cargar();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', `${FPS}`, '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-threads', '1', ruta], { stdio: ['pipe', 'inherit', 'inherit'] });
  const lienzo = createCanvas(W, H), c = lienzo.getContext('2d', { willReadFrequently: true });
  for (let k = Math.floor(i * TOTAL / PARTES); k < Math.floor((i + 1) * TOTAL / PARTES); k++) { cuadro(c, k / FPS); if (!ff.stdin.write(Buffer.from(lienzo.data()))) await once(ff.stdin, 'drain'); }
  ff.stdin.end(); const [codigo] = await once(ff, 'close'); process.exit(codigo);
}

async function todo(salida) {
  const { ESC } = require('./escenas'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dia1-'));
  const en = { cortes: ESC.slice(1).map((e) => e[0]), dia: cuando('día uno'), ayudante: cuando('ayudante'), conecto_golpe: cuando('de tu negocio') - 0.1, servicios: cuando('tus servicios'), horarios: cuando('tus horarios'), nadie: cuando('antes que nadie'), clienta: cuando('una clienta'), ofrece: cuando('ofrece'), cita: cuando('la cita') - 0.12, raro: cuando('algo raro') - 0.15, pasa: cuando('te lo pasa'), manana: cuando('mañana'), nombres: cuando('nombres'), guia: cuando('guía'), negocio: cuando('negocio', 1) };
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
