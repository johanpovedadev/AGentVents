// Guion de "El día 1 con tu ayudante": [inicio, fin, texto]. *resaltado*, | = cambia de pantalla, - une palabras.
const FRASES = [
  [0.10, 2.90, '¿Uñas a medias | y el *WhatsApp-sonando?*'],
  [3.15, 6.55, 'Así es tu *día-uno* con un ayudante.'],
  [6.90, 10.50, 'Primero lo conecto | al WhatsApp *de-tu-negocio.*'],
  [10.80, 14.30, 'Luego le enseñas | *tus-servicios* y *tus-horarios.*'],
  [14.60, 17.10, 'Y lo pruebas tú, | *antes-que-nadie.*'],
  [17.60, 20.40, 'Ahora sí. | Entra *una-clienta-nueva.*'],
  [20.65, 22.25, 'Tú sigues *pintando.*'],
  [22.60, 26.20, 'Él le ofrece *dos-horas* | y anota *la-cita.*'],
  [26.55, 29.80, '¿Preguntan *algo-raro?* | *Te-lo-pasa* a ti.'],
  [30.10, 34.10, 'Cierras el local | y mañana ya tiene *nombres-y-horas.*'],
  [34.50, 37.95, 'Comenta *GUÍA* | y dime qué negocio tienes.']
];
const DUR = 39.4;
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
  out[0].a = 0; out[0].ws.forEach((w) => { w.t = -1; });   // "¿Uñas a medias" ya está escrito en la portada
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
