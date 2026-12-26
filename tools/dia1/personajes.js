// Lion, la gata que hace uñas (Mila), la clienta oveja, el celular y el ayudante, dibujados con código.
const path = require('node:path');
const { loadImage } = require(process.env.CANVAS_MODULO || '@napi-rs/canvas');
const L = require('./lib');
const { OUT, OVEJA, C, cl, pr, lerp, back, spring, sen, cos, azar, lin, rad, rr, el, poly, smooth, curva, unir, trazo, linea, sh, brillo, glow, tr, text, mide } = L;
const CARAS = {};
async function cargar() {
  for (const n of ['neutral', 'hablando', 'parpadeo', 'feliz', 'sorprendido', 'celebrando', 'abajo', 'guino_h', 'decidido', 'pena2']) CARAS[n] = await loadImage(path.join(OVEJA, 'cabezas', `${n}.png`));
}
const parpadea = (t, cara = 'neutral', cada = 2.7) => ((t % cada) < 0.13 ? 'parpadeo' : cara);
const AZUL = (c, y0, y1) => lin(c, 0, y0, 0, y1, [C(0x3A5FA6), C(0x16264E)]);
function pata(c, x, y, r = 26, { dedos = 0, rot = 0, c1 = 0xFFDE8C, c2 = 0xEBA03E } = {}) {
  tr(c, x, y, 1, rot, () => {
    if (dedos) for (let i = 0; i < 4; i++) { const a = (-60 + i * 40) * Math.PI / 180; sh(c, el(sen(a) * r * 0.85, -cos(a) * r * 0.75, r * 0.42, r * 0.5), C(c1), { w: r * 0.13 }); }
    sh(c, el(0, 0, r, r * 0.95), rad(c, -r * 0.3, -r * 0.4, r * 1.5, [C(c1), C(c2)]), { w: r * 0.14 });
  });
}
function manga(c, a, q, b, w, rell) { const p = curva(a, q, b); trazo(c, p, OUT, w + 8); trazo(c, p, rell, w); }
// (x,y) = centro de la cabeza
function lion(c, x, y, s, cara = 'neutral', { rot = 0, izq = [-104, 300], der = [104, 300], codoI, codoD, cuerpo = true, detras } = {}) {
  tr(c, x, y, s, 0, () => {
    if (cuerpo) {
      const b = rr(-82, 140, 82, 345, 46);
      sh(c, b, lin(c, 0, 140, 0, 340, [C(0x2F4F8E), C(0x131F42)]), { w: 3.8, sombra: [8, 14, 0.35] }); brillo(c, b, -42, 180, 95, 0.22);
      sh(c, poly([[-34, 143], [0, 190], [34, 143]]), '#fff', { w: 2.8 });
      sh(c, el(-40, 192, 18), rad(c, -45, 186, 26, [C(0xFFBE50), C(0xDC6E19)]), { w: 2.6, out: '#fff' }); text(c, 'L', -40, 200, 23);
      if (detras) detras();
      for (const [sx, m, codo] of [[-1, izq, codoI], [1, der, codoD]]) if (m) { const h = [sx * 74, 176]; manga(c, h, codo || [(h[0] + m[0]) / 2 + sx * 34, (h[1] + m[1]) / 2 + 26], m, 46, AZUL(c, Math.min(h[1], m[1]) - 30, Math.max(h[1], m[1]) + 40)); pata(c, m[0], m[1]); }
    }
    tr(c, 0, 120, 1, rot, () => c.drawImage(CARAS[cara], -150, -260, 300, 302));
  });
}
// el ayudante: Lion pequeño con diadema dentro de un círculo
function ayudante(c, x, y, s, t, { cara, rot = 0, halo = 0.5 } = {}) {
  if (s <= 0.01) return;
  tr(c, x, y, s, rot, () => {
    glow(c, 0, 0, 230, 0xFFB04A, halo);
    sh(c, el(0, 0, 110), rad(c, -30, -40, 180, [C(0x4FD6C4), C(0x0F5A60)]), { w: 8, sombra: [12, 18, 0.45] });
    c.save(); c.clip(rr(-110, -190, 110, 110, 110)); c.drawImage(CARAS[cara || parpadea(t, 'neutral')], -122, -134, 244, 246); c.restore();
    // diadema: solo el audífono y el micrófono, para no tapar la cara
    sh(c, rr(84, -26, 122, 42, 18), lin(c, 84, 0, 122, 0, [C(0x4B4866), C(0x15122A)]), { w: 5 });
    trazo(c, curva([100, 40], [92, 88], [44, 84]), OUT, 14); trazo(c, curva([100, 40], [92, 88], [44, 84]), C(0x6A6488), 6);
    sh(c, el(40, 84, 13, 10), C(0xE0407A), { w: 4 });
  });
}
function ojosDe(c, dx, y, rx, ry, { ojos = [0, 0], parp = 0, iris = 0x3FA66B, parpado = [0xC9B8EC, 0xAE9BDD], ceja = 0, colCeja = 0x6E5AA0, vert = false }) {
  for (const sx of [-1, 1]) {
    const ex = sx * dx, o = el(ex, y, rx, ry); sh(c, o, '#fff', { w: 5 });
    c.save(); c.clip(o);
    const px = ex + ojos[0] * rx * 0.42, py = y + ojos[1] * ry * 0.42;
    c.fillStyle = C(iris); c.fill(el(px, py, rx * 0.62)); c.fillStyle = C(0x140A08); c.fill(vert ? el(px, py, rx * 0.3, rx * 0.5) : el(px, py, rx * 0.38)); c.fillStyle = '#fff'; c.fill(el(px + rx * 0.2, py - rx * 0.24, rx * 0.18));
    if (parp > 0) { const yy = y - ry - 2 + (2 * ry + 4) * parp; c.fillStyle = lin(c, 0, y - ry, 0, y + ry, parpado.map((k) => C(k))); c.fillRect(ex - rx - 10, y - ry - 15, 2 * rx + 20, yy - (y - ry - 15)); linea(c, ex - rx - 4, yy, ex + rx + 4, yy, OUT, 6); }
    c.restore(); trazo(c, o, OUT, 5);
    const yl = y - ry + 2 * ry * parp;
    for (let k = 0; k < 3; k++) { const xx = ex + sx * (rx * 0.62 + k * 6), y1 = Math.max(y - ry * 0.85 + k * 9, parp > 0.05 ? yl - 6 : -1e9); linea(c, xx, y1, xx + sx * (9 + k * 5), y1 - 15 + k * 4, OUT, 5.5); }
    if (ceja) trazo(c, smooth([[ex - sx * 26, y - ry - 18 - ceja * 14], [ex, y - ry - 28], [ex + sx * 28, y - ry - 16 + ceja * 4]]), C(colCeja), 9);
  }
}
const PELO = [0xDCCFF7, 0xA894DC];
// Mila, la gata de las uñas. (x,y) = centro de la cara. izq y der = manos, en coordenadas de ella
function gata(c, x, y, s, t = 0, { ojos = [0, 0], parp = 0, boca = 'plana', rot = 0, ceja = 0, cuerpo = true, izq, der, codoI, codoD, orejas = 0, antesManos, bolso = false } = {}) {
  tr(c, x, y, s, 0, () => {
    if (cuerpo) {
      sh(c, smooth([[-70, 110], [-176, 176], [-214, 330], [-206, 700], [206, 700], [214, 330], [176, 176], [70, 110]], true), lin(c, 0, 120, 0, 620, [C(0xFFF7EA), C(0xE6D3C2)]), { w: 6.5, sombra: [14, 24, 0.4] });
      const d = smooth([[-96, 236], [-118, 330], [-160, 420], [-166, 710], [166, 710], [160, 420], [118, 330], [96, 236]], true);
      for (const sx of [-1, 1]) linea(c, sx * 84, 250, sx * 66, 128, OUT, 30), linea(c, sx * 84, 250, sx * 66, 128, C(0xE0407A), 18);
      sh(c, d, lin(c, 0, 230, 0, 640, [C(0xFF7F93), C(0xC92F6B)]), { w: 6 }); brillo(c, d, -70, 290, 150, 0.3);
      sh(c, rr(-66, 372, 66, 480, 20), C(0xFFA5B2), { w: 4.5 }); sh(c, rr(-34, 330, -12, 420, 6), C(0xFFD27A), { w: 4 }); sh(c, rr(6, 344, 28, 420, 6), C(0x4FD6C4), { w: 4 }); sh(c, rr(-66, 404, 66, 480, 18), C(0xF06482), { w: 4.5 });
    }
    tr(c, 0, 96, 1, rot, () => {
      c.translate(0, -96);
      sh(c, el(10, -168, 66, 58), rad(c, -10, -190, 110, PELO.map((k) => C(k))), { w: 6.5 }); trazo(c, smooth([[-22, -190], [8, -206], [40, -190]]), C(0x7A63B8, 0.55), 6); trazo(c, smooth([[-30, -164], [8, -178], [50, -160]]), C(0x7A63B8, 0.4), 5);
      for (const sx of [-1, 1]) tr(c, sx * 88, -84, 1, sx * (18 + orejas), () => { sh(c, smooth([[-52, 26], [-34, -60], [sx * 8, -104], [36, -56], [52, 26]], true), lin(c, 0, -100, 0, 20, PELO.map((k) => C(k))), { w: 6.5 }); sh(c, smooth([[-26, 12], [-16, -36], [sx * 4, -66], [20, -34], [28, 12]], true), C(0xF6A0B4), { w: 0 }); });
      const f = smooth([[0, -124], [92, -104], [148, -22], [138, 58], [78, 112], [0, 124], [-78, 112], [-138, 58], [-148, -22], [-92, -104]], true);
      sh(c, f, rad(c, -40, -60, 250, PELO.map((k) => C(k))), { w: 6.5, sombra: [6, 12, 0.3] }); brillo(c, f, -50, -70, 100, 0.45);
      sh(c, rr(-86, -128, 86, -96, 16), lin(c, 0, -128, 0, -96, [C(0xFF8A7A), C(0xE0407A)]), { w: 5.5 });
      for (const sx of [-1, 1]) { c.fillStyle = rad(c, sx * 98, 44, 34, [C(0xFF7E9A, 0.55), C(0xFF7E9A, 0)]); c.fill(el(sx * 98, 44, 34)); for (let k = 0; k < 3; k++) trazo(c, curva([sx * 78, 52 + k * 13], [sx * 130, 44 + k * 18], [sx * 176, 36 + k * 26 + 3 * sen(t * 2 + k)]), C(0xFFFFFF, 0.85), 4); }
      c.fillStyle = C(0xFFF7F0); c.fill(unir(el(-26, 62, 38, 30), el(26, 62, 38, 30)));
      ojosDe(c, 60, -16, 42, 46, { ojos, parp, ceja, vert: true });
      sh(c, smooth([[-15, 34], [0, 30], [15, 34], [0, 50]], true), C(0xF2708E), { w: 4 }); linea(c, 0, 50, 0, 64, OUT, 5);
      if (boca === 'plana') trazo(c, smooth([[-26, 78], [0, 74], [26, 78]]), OUT, 6);
      else if (boca === 'sonrisa') trazo(c, smooth([[-34, 60], [-18, 80], [0, 64], [18, 80], [34, 60]]), OUT, 6);
      else if (boca === 'mal') trazo(c, smooth([[-30, 86], [-14, 72], [0, 80], [14, 70], [30, 84]]), OUT, 6);
      else if (boca === 'o') sh(c, el(0, 86, 16, 19), C(0x8A2430), { w: 5 });
      else if (boca === 'risa') { const m = smooth([[-38, 64], [0, 72], [38, 64], [26, 104], [0, 114], [-26, 104]], true); sh(c, m, C(0x8A2430), { w: 5 }); c.save(); c.clip(m); c.fillStyle = C(0xF27986); c.fill(el(0, 116, 24, 20)); c.restore(); }
    });
    if (antesManos) antesManos();
    for (const [sx, m, codo] of [[-1, izq, codoI], [1, der, codoD]]) if (m) { const h = [sx * 164, 214]; manga(c, h, codo || [(h[0] + m[0]) / 2 + sx * 50, (h[1] + m[1]) / 2 + 40], m, 66, lin(c, 0, Math.min(h[1], m[1]), 0, Math.max(h[1], m[1]) + 40, [C(0xFFF7EA), C(0xDCC5B4)])); pata(c, m[0], m[1], 42, { dedos: 1, rot: m[2] ?? 0, c1: PELO[0], c2: PELO[1] }); }
  });
}
const _r = azar(7), RIZOS = [];
for (let i = 0; i < 500; i++) { const a = _r() * 6.283, r = Math.sqrt(_r()) * 0.93, x = cos(a) * r * 262, y = sen(a) * r * 228; if (RIZOS.every((q) => (x - q[0]) ** 2 + (y - q[1]) ** 2 > 46 ** 2)) RIZOS.push([x, y, _r() * 6.283, 15 + _r() * 9]); }
let _lana;
function lana() { if (!_lana) { _lana = el(0, 0, 254, 221); for (let i = 0; i < 17; i++) { const a = 6.283 * i / 17 + 0.1, k = 1 + 0.16 * sen(i * 2.4 + 3); unir(_lana, el(cos(a) * 249, sen(a) * 217, 60 * k, 58 * k)); } } return _lana; }
const PIEL = [0xFFE3CC, 0xF2B695];
function oveja(c, x, y, s, t = 0, { ojos = [0, 0], parp = 0, boca = 'sonrisa', rot = 0, cuerpo = true, capa = [0x4FD6C4, 0x14706F] } = {}) {
  tr(c, x, y, s, 0, () => {
    if (cuerpo) { sh(c, smooth([[-60, 120], [-190, 190], [-300, 330], [-330, 700], [330, 700], [300, 330], [190, 190], [60, 120]], true), lin(c, -300, 150, 300, 620, capa.map((k) => C(k))), { sombra: [14, 26, 0.4] }); trazo(c, smooth([[-105, 128], [-40, 168], [40, 168], [105, 128]]), OUT, 50); trazo(c, smooth([[-105, 128], [-40, 168], [40, 168], [105, 128]]), C(0xFFF6E6), 37); }
    tr(c, 0, 130, 1, rot, () => {
      c.translate(0, -130);
      for (const sx of [-1, 1]) tr(c, sx * 128, -18, 1, sx * 22, () => { sh(c, el(sx * 62, 0, 72, 34), lin(c, 0, -30, 0, 34, PIEL.map((k) => C(k))), { w: 6 }); sh(c, el(sx * 66, 3, 44, 17), C(0xF08F86), { w: 0 }); });
      tr(c, 0, -175, 1, 0, () => { const p = lana(); trazo(c, p, OUT, 15); c.fillStyle = rad(c, -90, -130, 480, [C(0xFFFDF6), C(0xF7E9D2), C(0xD9BFA0)]); c.fill(p); c.save(); c.clip(p); for (const [a, b, g, r] of RIZOS) { const q = new L.Path2D(); q.arc(a, b, r, g, g + 4.1); trazo(c, q, C(0xC9A985, 0.75), 5); } c.restore(); });
      const f = smooth([[0, -120], [98, -96], [132, -10], [104, 92], [56, 146], [0, 158], [-56, 146], [-104, 92], [-132, -10], [-98, -96]], true);
      sh(c, f, rad(c, -30, -40, 230, PIEL.map((k) => C(k))), { w: 6.5, sombra: [6, 12, 0.3] }); brillo(c, f, -40, -50, 90, 0.4);
      for (const sx of [-1, 1]) { c.fillStyle = rad(c, sx * 86, 58, 32, [C(0xFF7E7E, 0.5), C(0xFF7E7E, 0)]); c.fill(el(sx * 86, 58, 30)); }
      [[-62, -112, 36], [-14, -120, 42], [40, -114, 36]].forEach(([a, b, r]) => sh(c, el(a, b, r, r * 0.8), rad(c, a - 8, b - 12, r * 1.6, [C(0xFFFDF6), C(0xE3CDAE)]), { w: 5 }));
      ojosDe(c, 54, -22, 40, 45, { ojos, parp, iris: 0x4A2A1A, parpado: [0xF4BE9E, 0xE8A583] });
      trazo(c, smooth([[-24, 54], [-12, 64], [0, 68], [12, 64], [24, 54]]), C(0xC4604F), 9); linea(c, 0, 68, 0, 86, OUT, 5);
      if (boca === 'sonrisa') trazo(c, smooth([[-34, 88], [-16, 108], [0, 88], [16, 108], [34, 88]]), OUT, 6.5); else sh(c, el(0, 110, 17, 21), C(0x8A2430), { w: 5 });
    });
  });
}
// ---------- objetos ----------
function tel(c, x, y, s, rot, pantalla, { halo = 0, w = 200, h = 400 } = {}) {
  tr(c, x, y, s, rot, () => {
    if (halo) glow(c, 0, 0, h * 0.95, 0x7CF0B8, halo);
    sh(c, rr(-w / 2 - 14, -h / 2 - 14, w / 2 + 14, h / 2 + 14, 40), lin(c, -w / 2, -h / 2, w / 2, h / 2, [C(0x4B4866), C(0x15122A)]), { w: 5, sombra: [14, 22, 0.45] });
    const p = rr(-w / 2, -h / 2, w / 2, h / 2, 28); c.save(); c.clip(p); c.fillStyle = lin(c, 0, -h / 2, 0, h / 2, [C(0xEAF6EF), C(0xCFE9DC)]); c.fill(p); c.translate(-w / 2, -h / 2); if (pantalla) pantalla(w, h); c.restore();
    c.save(); c.clip(p); c.fillStyle = C(0xFFFFFF, 0.07); c.fill(poly([[-w / 2, -h / 2], [w * 0.1, -h / 2], [-w * 0.3, h / 2], [-w / 2, h / 2]])); c.restore();
  });
}
function renglones(c, s, tam, ancho, f = 'PopS') { const out = ['']; for (const w of s.split(' ')) { const n = `${out.at(-1)} ${w}`.trim(); if (out.at(-1) && mide(c, n, tam, f) > ancho) out.push(w); else out[out.length - 1] = n; } return out; }
// burbuja de chat; x = borde (izquierdo si entra, derecho si sale). Devuelve su alto
function globo(c, s, x, y, tam, { mio = false, p = 1, ancho = 135, col, colTexto = 0x2A1A3A } = {}) {
  const ls = renglones(c, s, tam, ancho), wd = Math.max(...ls.map((l) => mide(c, l, tam, 'PopS'))) + tam * 1.3, hh = ls.length * tam * 1.28 + tam * 0.8;
  if (p > 0) tr(c, x, y + hh / 2, p < 1 ? lerp(0.4, 1, back(p)) : 1, 0, () => { const a = mio ? -wd : 0; sh(c, rr(a, -hh / 2, a + wd, hh / 2, tam * 0.7), col || C(mio ? 0xFFB65C : 0xFFFFFF), { w: 0, sombra: [tam * 0.2, tam * 0.35, 0.25] }); ls.forEach((l, i) => text(c, l, a + tam * 0.65, -hh / 2 + tam * 0.4 + tam * 1.28 * (i + 0.72), tam, { col: C(colTexto), f: 'PopS', al: 'l' })); });
  return hh;
}
function barra(c, w, tit, tam = 17) { c.fillStyle = C(0x2C2648); c.fillRect(0, 0, w, tam * 2.7); sh(c, el(tam * 1.3, tam * 1.35, tam * 0.78), C(0xF6E3C6), { w: 0 }); text(c, tit, tam * 2.5, tam * 1.7, tam, { al: 'l', f: 'PopS' }); }
// chat: lista de [texto, segundo, 1 si lo escribe el negocio]
const chat = (c, t, tit, msgs, tam = 17) => (w) => { barra(c, w, tit); let y = 58; for (const [s, a, mio] of msgs) y += globo(c, s, mio ? w - 12 : 12, y, tam, { mio: !!mio, p: pr(t, a, a + 0.22), ancho: 136 }) + 11; };
// frasco de esmalte
function frasco(c, x, y, s, col, tapa = true) { tr(c, x, y, s, 0, () => { const b = rr(-36, -62, 36, 22, 20); sh(c, b, lin(c, -36, 0, 36, 0, [C(col), C(col, 1)]), { w: 5, sombra: [6, 10, 0.35] }); brillo(c, b, -16, -44, 44, 0.65); if (tapa) sh(c, rr(-17, -146, 17, -60, 9), lin(c, -17, 0, 17, 0, [C(0x4B4866), C(0x15122A)]), { w: 5 }); }); }
// brocha: (x,y) = punta
function brocha(c, x, y, s, rot, col) { tr(c, x, y, s, rot, () => { sh(c, rr(-20, -210, 20, -74, 11), lin(c, -20, 0, 20, 0, [C(0x5B567C), C(0x15122A)]), { w: 5.5, sombra: [8, 12, 0.35] }); sh(c, rr(-6, -78, 6, -34, 3), C(0xD6DEEA), { w: 4 }); sh(c, smooth([[-11, -40], [-14, -16], [0, 2], [14, -16], [11, -40]], true), C(col), { w: 4 }); }); }
// mano de la clienta con cuatro uñas largas. pint = cuánto lleva cada una (0 a 1); raya = accidente
const UNAS = [[-168, -150, -16], [-62, -214, -5], [52, -216, 5], [158, -160, 16]];
function manoClienta(c, x, y, s, rot, pint, col, raya = 0) {
  tr(c, x, y, s, rot, () => {
    const p = PIEL.map((k) => C(k));
    sh(c, smooth([[-160, 330], [-190, 150], [-176, 10], [0, -40], [176, 10], [190, 150], [160, 330]], true), lin(c, 0, -40, 0, 330, p), { w: 8, sombra: [12, 20, 0.35] });
    UNAS.forEach(([ux, uy, g]) => tr(c, ux, uy, 1, g, () => { sh(c, rr(-48, -58, 48, 220, 48), lin(c, 0, -60, 0, 220, p), { w: 8 }); }));
    c.fillStyle = lin(c, 0, 20, 0, 330, [C(0xF9CDB0), C(0xF2B695)]); c.fill(smooth([[-150, 320], [-172, 150], [-150, 60], [0, 40], [150, 60], [172, 150], [150, 320]], true));
    UNAS.forEach(([ux, uy, g], i) => tr(c, ux, uy, 1, g, () => {
      for (const k of [66, 80]) trazo(c, curva([-20, k], [0, k + 7], [20, k]), C(0xC98A6E, 0.8), 5);
      const u = rr(-34, -108, 34, 6, 34); sh(c, u, C(0xFFEDE2), { w: 6 });
      if (pint[i] > 0) { c.save(); c.clip(u); c.fillStyle = lin(c, -34, 0, 34, 0, [C(col[0]), C(col[1])]); const h = 118 * cl(pint[i]); c.fill(rr(-40, 8 - h, 40, 20, 16)); c.restore(); brillo(c, u, -12, -76, 40, 0.75 * cl(pint[i])); trazo(c, u, OUT, 6); }
    }));
    if (raya > 0) { const q = smooth([[52, -250], [96, -180], [40, -120], [120, -60], [60, 10], [150, 70]]); c.save(); c.setLineDash([700 * raya, 2000]); trazo(c, q, C(col[1]), 34); trazo(c, q, C(col[0]), 24); c.setLineDash([]); c.restore(); }
    sh(c, unir(unir(unir(el(-120, 340, 92, 72), el(0, 360, 110, 80)), el(120, 340, 92, 72)), rr(-150, 340, 150, 470, 40)), rad(c, -60, 300, 300, [C(0xFFFDF6), C(0xE3CDAE)]), { w: 8 });
  });
}
module.exports = { cargar, CARAS, parpadea, pata, manga, lion, ayudante, gata, oveja, tel, globo, barra, chat, frasco, brocha, manoClienta, UNAS, renglones };
