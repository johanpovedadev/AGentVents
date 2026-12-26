// Guion de "A mano vs con ayudante": [inicio, fin, texto]. *resaltado*, | = cambia de pantalla, - une palabras.
const FRASES = [
  [0.10, 4.00, '¿Huecos en tu agenda? | *Es-que-agendas-a-mano.*'],
  [4.28, 7.68, 'Estás pintando, | contestas *tres-horas-después...*'],
  [7.96, 11.11, '...y ella ya agendó *en-otro-lado.*'],
  [11.39, 12.79, '¿Me *equivoco?*'],
  [13.07, 16.47, 'Ahora, el mismo día, | *con-un-ayudante.*'],
  [16.75, 20.65, 'A las nueve de la noche | *responde-al-instante.*'],
  [20.93, 25.33, 'Ofrece *dos-horas* | y la cita *queda-en-tu-agenda.*'],
  [25.61, 28.51, 'El día antes | *le-recuerda-la-cita.*'],
  [28.79, 31.44, '¿Algo raro? | *Te-lo-pasa* a ti.'],
  [31.72, 37.37, 'Un estudio de pilates: | *noventa-y-seis-mensajes* en una semana.'],
  [37.65, 41.80, 'No necesitas más horas. | *Que-no-se-escape-nadie.*'],
  [42.08, 45.23, 'Trabajo con *pocos-negocios* a la vez.'],
  [45.51, 48.91, 'Comenta *GUÍA* | y dime qué negocio tienes.']
];
const DUR = 50.3;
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
  out[0].a = 0; out[0].ws.forEach((w) => { w.t = -1; });   // "¿Huecos en tu agenda?" ya está escrito en la portada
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
