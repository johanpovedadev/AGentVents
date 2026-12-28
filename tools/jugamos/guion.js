// Guion de "Mami, ¿jugamos?" (serie de la profe de pilates, capítulo 1): [inicio, fin, texto].
// *resaltado*, | = cambia de renglón, - une palabras. La voz es la de Lion, a unas 4 sílabas por segundo.
const FRASES = [
  [0.10, 2.70, 'Ocho y media. | Por fin *a-jugar.*'],
  [2.90, 4.70, 'Y suena *el-WhatsApp.*'],
  [4.90, 8.95, 'Profe, ¿me pasas la clase | de mañana *a-las-siete?*'],
  [9.15, 12.70, 'Caro suelta la ficha | y abre *el-cuaderno.*'],
  [12.90, 15.55, '¿Hay cupo? | ¿Cuántas *clases-le-quedan?*'],
  [15.75, 18.65, 'Y la niña | *se-cansa* de esperar.'],
  [18.90, 22.50, '¿Te ha pasado? | Ahora, *con-un-ayudante.*'],
  [22.75, 26.80, 'Él revisa que le queden *clases* | y que haya *cupo.*'],
  [27.05, 30.10, 'Le mueve la clase | y *se-la-confirma.*'],
  [30.35, 32.40, 'Y Caro *ni-se-paró.*'],
  [32.65, 35.90, 'Él cuida *tu-agenda.* | Tú, *a-los-tuyos.*'],
  [36.20, 39.65, 'Comenta *GUÍA* y te mando | *los-tres-mensajes.*'],
  [39.90, 41.90, 'Mañana, *la-parte-dos.*']
];
const DUR = 43.6;
const voz = (s) => s.replace(/\*/g, '').replace(/-/g, ' ').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
const silabas = (w) => Math.max(1, (w.toLowerCase().replace('whatsapp', 'guasap').replace(/([qg])u(?=[eiéí])/g, '$1').match(/[aeiouáéíóúü]+/g) || []).length);

// Reparte cada frase en palabras con su segundo, según sus sílabas y pausas.
function plan() {
  const out = [];
  for (const [a, b, s] of FRASES) {
    const palabras = [];
    s.split('|').forEach((parte, i) => parte.trim().split(/\s+/).forEach((w) => {
      const ult = w.replace(/\*/g, '').slice(-1);
      palabras.push({ i, w, peso: silabas(w.replace(/-/g, ' ')) + (',:.…?'.includes(ult) ? 1 : 0) });
    }));
    const esc = (b - a - 0.25) / palabras.reduce((x, p) => x + p.peso, 0);
    let t = a + 0.05;
    for (const p of palabras) { p.t = t; t += p.peso * esc; }
    const partes = [...new Set(palabras.map((p) => p.i))].map((i) => palabras.filter((p) => p.i === i));
    partes.forEach((l, i) => {
      let hi = false;
      const ws = l.map((p) => {
        const clave = p.w.startsWith('*') || hi;
        hi = clave && !p.w.endsWith('*');
        return { txt: p.w.replace(/\*/g, '').replace(/-/g, ' '), t: p.t, clave };
      });
      out.push({ a: l[0].t - 0.04, b: i + 1 < partes.length ? partes[i + 1][0].t - 0.02 : b + 0.14, ws });
    });
  }
  out.push({ a: FRASES.at(-1)[1] + 0.14, b: DUR + 1, ws: [{ txt: 'Comenta', t: 0, clave: false }, { txt: 'GUÍA', t: 0, clave: true }] });
  return out;
}
const PARTES = plan();
function cuando(palabra, n = 0) {
  let k = 0;
  for (const p of PARTES) for (const w of p.ws) if (w.txt.toLowerCase().includes(palabra.toLowerCase()) && k++ === n) return w.t;
  throw new Error(`No está "${palabra}" en el guion`);
}
const frasesVoz = () => FRASES.map(([inicio, fin, s]) => ({ inicio, fin, voz: voz(s) }));
module.exports = { FRASES, DUR, PARTES, cuando, frasesVoz, voz, silabas };
