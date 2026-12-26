// Dibujo 2D con capas sobre canvas (Skia): colores, curvas, cámara, tarjetas y subtítulos por palabra.
const path = require('node:path');
const { createCanvas, GlobalFonts, Path2D, PathOp } = require(process.env.CANVAS_MODULO || '@napi-rs/canvas');
const { PARTES } = require('./guion');
const OVEJA = path.join(__dirname, '..', 'oveja');
GlobalFonts.registerFromPath(path.join(OVEJA, 'Poppins-ExtraBold.ttf'), 'PopX');
GlobalFonts.registerFromPath(path.join(OVEJA, 'Poppins-SemiBold.ttf'), 'PopS');
const W = 1080, H = 1920, FPS = 30, OUT = '#40200E';
const C = (h, a = 1) => `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${Math.max(0, Math.min(1, a))})`;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pr = (t, a, b) => cl((t - a) / (b - a));
const lerp = (a, b, p) => a + (b - a) * p;
const eo = (p) => 1 - (1 - p) ** 3, ei = (p) => p ** 3, eio = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const back = (p, s = 1.9) => { p = cl(p); return 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2; };
const spring = (t, f = 2.6, d = 6) => (t <= 0 ? 0 : 1 - Math.exp(-d * t) * Math.cos(2 * Math.PI * f * t));
const sen = Math.sin, cos = Math.cos;
function azar(semilla) { let s = semilla >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; }
function grad(g, cols, pos) { cols.forEach((k, i) => g.addColorStop(pos ? pos[i] : i / (cols.length - 1), k)); return g; }
const lin = (c, x0, y0, x1, y1, cols, pos) => grad(c.createLinearGradient(x0, y0, x1, y1), cols, pos);
const rad = (c, x, y, r, cols, pos) => grad(c.createRadialGradient(x, y, 0, x, y, Math.max(r, 0.1)), cols, pos);
const rr = (x0, y0, x1, y1, r) => { const p = new Path2D(); p.roundRect(x0, y0, x1 - x0, y1 - y0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2)); return p; };
const el = (x, y, rx, ry = rx) => { const p = new Path2D(); p.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); return p; };
const poly = (pts, cerrar = true) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); if (cerrar) p.closePath(); return p; };
function smooth(pts, cerrar = false) {
  const p = new Path2D(), n = pts.length, g = (i) => (cerrar ? pts[(i + n) % n] : pts[cl(i, 0, n - 1)]);
  p.moveTo(...pts[0]);
  for (let i = 0; i < (cerrar ? n : n - 1); i++) {
    const [a, b, q, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    p.bezierCurveTo(b[0] + (q[0] - a[0]) / 6, b[1] + (q[1] - a[1]) / 6, q[0] - (d[0] - b[0]) / 6, q[1] - (d[1] - b[1]) / 6, q[0], q[1]);
  }
  if (cerrar) p.closePath();
  return p;
}
const curva = (a, q, b) => { const p = new Path2D(); p.moveTo(...a); p.quadraticCurveTo(...q, ...b); return p; };
const unir = (a, b) => { a.op(b, PathOp.Union); return a; };
function trazo(c, p, col, w, tapa = 'round') { c.strokeStyle = col; c.lineWidth = w; c.lineCap = tapa; c.lineJoin = 'round'; c.stroke(p); }
const linea = (c, x0, y0, x1, y1, col, w, tapa) => trazo(c, poly([[x0, y0], [x1, y1]], false), col, w, tapa);
// figura con borde, relleno y sombra
function sh(c, p, fill, { w = 7, out = OUT, sombra } = {}) {
  if (sombra) { c.save(); c.shadowColor = C(0x140A1E, sombra[2] ?? 0.4); c.shadowBlur = sombra[1] * 2; c.shadowOffsetY = sombra[0]; c.fillStyle = '#140A1E'; c.fill(p); c.restore(); }
  if (w) trazo(c, p, out, w * 2);
  c.fillStyle = fill; c.fill(p);
}
function brillo(c, p, x, y, r, a = 0.35, col = 0xFFFFFF) { c.save(); c.clip(p); c.fillStyle = rad(c, x, y, r, [C(col, a), C(col, 0)]); c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); }
function glow(c, x, y, r, col, a = 0.6) { c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = rad(c, x, y, r, [C(col, a), C(col, a * 0.35), C(col, 0)], [0, 0.45, 1]); c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); }
function tr(c, x, y, s, rot, f, sy) { c.save(); c.translate(x, y); if (rot) c.rotate(rot * Math.PI / 180); c.scale(s || 1e-4, (sy ?? s) || 1e-4); f(); c.restore(); }
function cam(c, x, y, z, rot, f) { c.save(); c.translate(W / 2, H / 2); c.rotate(rot * Math.PI / 180); c.scale(z, z); c.translate(-x, -y); f(); c.restore(); }
const fuente = (tam, f = 'PopX') => `${tam}px ${f}`;
function mide(c, s, tam, f) { c.font = fuente(tam, f); return c.measureText(s).width; }
function text(c, s, x, y, tam, { col = '#fff', f = 'PopX', al = 'c', borde = 0, colBorde = '#1C1130', sombra = 0 } = {}) {
  c.font = fuente(tam, f); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const w = c.measureText(s).width, x0 = al === 'c' ? x - w / 2 : al === 'r' ? x - w : x;
  if (borde) { c.save(); if (sombra) { c.shadowColor = C(0x0A0614, 0.7); c.shadowBlur = sombra * 2; } c.strokeStyle = colBorde; c.lineWidth = borde; c.lineJoin = 'round'; c.strokeText(s, x0, y); c.restore(); }
  c.fillStyle = col; c.fillText(s, x0, y); return w;
}
// número en tarjeta oscura
function insignia(c, s, x, y, tam, c1, c2, esc = 1, rot = 0) {
  if (esc <= 0.01) return;
  const w = mide(c, s, tam), px = tam * 0.42, py = tam * 0.14;
  glow(c, x, y, (w / 2 + tam) * esc, c2, 0.5);
  tr(c, x, y, esc, rot, () => {
    const b = rr(-w / 2 - px, -tam * 0.5 - py, w / 2 + px, tam * 0.5 + py, tam * 0.3);
    sh(c, b, lin(c, 0, -tam * 0.6, 0, tam * 0.6, [C(0x33264A), C(0x150E24)]), { w: 0, sombra: [tam * 0.08, tam * 0.09, 0.55] });
    trazo(c, b, lin(c, 0, -tam * 0.6, 0, tam * 0.6, [C(c1), C(c2)]), Math.max(4, tam * 0.04));
    text(c, s, 0, tam * 0.355, tam, { col: lin(c, 0, -tam * 0.35, 0, tam * 0.4, [C(c1), C(c2)]) });
  });
}
function chulo(c, x, y, r, esc) { if (esc > 0) tr(c, x, y, esc, 0, () => { glow(c, 0, 0, r * 2.4, 0x5FE88A, 0.5); sh(c, el(0, 0, r), rad(c, -r * 0.3, -r * 0.4, r * 1.6, [C(0x9CF5A8), C(0x1F9A54)]), { w: r * 0.1, sombra: [r * 0.12, r * 0.18, 0.4] }); trazo(c, smooth([[-r * 0.45, 0.04 * r], [-r * 0.14, r * 0.37], [r * 0.48, -r * 0.35]]), '#fff', r * 0.24); }); }
const _fondos = {};
function fondo(nombre, w, h, f) { if (!_fondos[nombre]) { const k = createCanvas(w, h); f(k.getContext('2d')); _fondos[nombre] = k; } return _fondos[nombre]; }
function polvo(c, t, n = 26, semilla = 1, col = 0xFFF0D0, al = 0.45) {
  const r = azar(semilla);
  for (let i = 0; i < n; i++) { const x = r() * 1300 - 100 + sen(t * 0.8 + i) * 30, y = ((r() * 2000 - t * (20 + r() * 40)) % 2000 + 2000) % 2000, q = 2 + r() * 5; c.fillStyle = C(col, al * (0.4 + 0.6 * Math.abs(sen(t * 1.4 + i)))); c.fill(el(x, y, q)); }
}
function vineta(c, a = 0.45, col = 0x120A20) { c.fillStyle = rad(c, W / 2, H / 2, 1180, [C(col, 0), C(col, 0), C(col, a)], [0, 0.55, 1]); c.fillRect(0, 0, W, H); }
function rayos(c, x, y, t, col = 0xFFE0A0, a = 0.12) { for (let k = 0; k < 16; k++) { const g = k * Math.PI / 8 + t * 0.2; c.fillStyle = C(col, a); c.fill(poly([[x, y], [x + 1900 * cos(g), y + 1900 * sen(g)], [x + 1900 * cos(g + 0.19), y + 1900 * sen(g + 0.19)]])); } }
function onda(c, x, y, t, t0, col = 0x9CF5C8, n = 3, R = 260) { for (let k = 0; k < n; k++) { const d = t - t0 - k * 0.14; if (d > 0 && d < 0.6) trazo(c, el(x, y, 60 + R * eo(d / 0.6)), C(col, 0.8 * (1 - d / 0.6)), 10 * (1 - d / 0.6) + 1); } }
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
        if (w.clave) { sh(c, rr(-wd / 2, -tam * 0.62, wd / 2, tam * 0.56, tam * 0.24), lin(c, 0, -tam * 0.6, 0, tam * 0.6, [C(0xFF8A7A), C(0xE0407A)]), { w: 0, sombra: [8, 12, 0.45] }); text(c, w.txt, 0, tam * 0.33, tam); }
        else text(c, w.txt, 0, tam * 0.33, tam, { col: w.t === actual ? '#fff' : '#E3DDF0', borde: tam * 0.17, sombra: 10 });
      });
      x += wd + sp;
    }
  });
}
module.exports = { createCanvas, Path2D, W, H, FPS, OUT, OVEJA, C, cl, pr, lerp, eo, ei, eio, back, spring, sen, cos, azar, lin, rad, rr, el, poly, smooth, curva, unir, trazo, linea, sh, brillo, glow, tr, cam, mide, text, insignia, chulo, fondo, polvo, vineta, rayos, onda, subtitulo };
