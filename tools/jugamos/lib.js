// Lo mismo de tools/dia1/lib.js, con los subtítulos de este guion y un filtro para quitarle color a la escena.
const base = require('../dia1/lib');
const { PARTES } = require('./guion');
const { W, C, lin, rr, sh, text, mide, tr, lerp, spring } = base;
function subtitulo(c, t, y = 350, tam = 76) {
  c.fillStyle = lin(c, 0, 0, 0, 620, [C(0x140A24, 0.6), C(0x140A24, 0.42), C(0x140A24, 0)], [0, 0.55, 1]); c.fillRect(0, 0, W, 620);
  const p = PARTES.find((q) => q.a <= t && t < q.b); if (!p) return;
  const sp = tam * 0.27, lineas = [[]]; let lw = 0;
  for (const w of p.ws) {
    const wd = mide(c, w.txt, tam) + (w.clave ? tam * 0.44 : 0);
    if (lineas.at(-1).length && lw + sp + wd > 930) { lineas.push([]); lw = 0; }
    lineas.at(-1).push({ w, wd }); lw += wd + (lineas.at(-1).length > 1 ? sp : 0);
  }
  const alto = tam * 1.34, y0 = y - (lineas.length - 1) * alto / 2, actual = Math.max(...p.ws.filter((w) => w.t <= t).map((w) => w.t), -1);
  lineas.forEach((l, i) => {
    let x = W / 2 - (l.reduce((a, q) => a + q.wd, 0) + sp * (l.length - 1)) / 2; const yy = y0 + i * alto;
    for (const { w, wd } of l) {
      if (t >= w.t) tr(c, x + wd / 2, yy, lerp(0.72, 1, spring(t - w.t + 0.03, 3, 13)), 0, () => {
        if (w.clave) { sh(c, rr(-wd / 2, -tam * 0.62, wd / 2, tam * 0.56, tam * 0.24), lin(c, 0, -tam * 0.6, 0, tam * 0.6, [C(0xFFC46A), C(0xE0607A)]), { w: 0, sombra: [8, 12, 0.45] }); text(c, w.txt, 0, tam * 0.33, tam); }
        else text(c, w.txt, 0, tam * 0.33, tam, { col: w.t === actual ? '#fff' : '#E3DDF0', borde: tam * 0.17, sombra: 10 });
      });
      x += wd + sp;
    }
  });
}
// k = 0 a color, 1 = gris del todo (con un tinte azul frío para que se sienta la espera)
function gris(c, k) {
  if (k <= 0.01) return;
  c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = C(0x808080, Math.min(1, k)); c.fillRect(0, 0, W, base.H); c.restore();
  c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = C(0xB8C4E0, 0.35 * k); c.fillRect(0, 0, W, base.H); c.restore();
}
module.exports = { ...base, subtitulo, gris };
