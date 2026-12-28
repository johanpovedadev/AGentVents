// Caro (la profe de pilates, coneja), la niña (conejita), el rompecabezas, el cuaderno y la agenda.
// Son personajes inventados: no se parecen a nadie real. Lion, el ayudante y el celular salen de tools/dia1.
const L = require('./lib');
const P = require('../dia1/personajes');
const { OUT, C, cl, pr, lerp, back, sen, cos, lin, rad, rr, el, poly, smooth, curva, trazo, linea, sh, brillo, glow, tr, text, mide } = L;
const PIEL_CARO = [0xFBF1E6, 0xD9BFA6], PIEL_NINA = [0xFFF8F0, 0xEAD5C2];
function ojos(c, dx, y, rx, ry, { mira = [0, 0], parp = 0, pestanas = true, brilloOjo = 1 } = {}) {
  for (const sx of [-1, 1]) {
    const ex = sx * dx, o = el(ex, y, rx, ry);
    sh(c, o, '#fff', { w: 5 });
    c.save(); c.clip(o);
    const px = ex + mira[0] * rx * 0.4, py = y + mira[1] * ry * 0.4;
    c.fillStyle = rad(c, px, py - rx * 0.2, rx * 0.8, [C(0x9A5A34), C(0x4A2414)]); c.fill(el(px, py, rx * 0.66, ry * 0.7));
    c.fillStyle = C(0x1A0A06); c.fill(el(px, py, rx * 0.36, ry * 0.4));
    c.fillStyle = C(0xFFFFFF, brilloOjo); c.fill(el(px + rx * 0.22, py - ry * 0.26, rx * 0.2)); c.fill(el(px - rx * 0.18, py + ry * 0.22, rx * 0.09));
    if (parp > 0) { const yy = y - ry + 2 * ry * parp; c.fillStyle = lin(c, 0, y - ry, 0, y + ry, [C(0xF2DCCB), C(0xE2C3AC)]); c.fillRect(ex - rx - 10, y - ry - 10, 2 * rx + 20, yy - (y - ry - 10)); linea(c, ex - rx - 4, yy, ex + rx + 4, yy, OUT, 6); }
    c.restore(); trazo(c, o, OUT, 5);
    if (pestanas) for (let k = 0; k < 2; k++) { const yl = y - ry * 0.6 + k * 12 + 2 * ry * parp * 0.8; linea(c, ex + sx * rx * 0.82, yl, ex + sx * (rx * 0.82 + 16), yl - 12 + k * 6, OUT, 5); }
  }
}
// (x,y) = centro de la cara. izq/der = manos en coordenadas de ella. nina: conejita en pijama.
function coneja(c, x, y, s, t = 0, { nina = false, mira = [0, 0], parp = 0, boca = 'sonrisa', rot = 0, cuerpo = true, izq, der, codoI, codoD, orejas = 0, rubor = 0.5, antesManos, regazo = true } = {}) {
  const piel = nina ? PIEL_NINA : PIEL_CARO, ropa = nina ? [0xFFD86A, 0xF0A23E] : [0x4FD6C4, 0x177E86];
  tr(c, x, y, s, 0, () => {
    if (cuerpo) {
      const b = smooth([[-62, 112], [-160, 176], [-196, 330], [-190, 560], [190, 560], [196, 330], [160, 176], [62, 112]], true);
      sh(c, b, lin(c, 0, 120, 0, 560, ropa.map((k) => C(k))), { w: 6.5, sombra: [14, 24, 0.4] }); brillo(c, b, -60, 200, 170, 0.28);
      if (nina) { for (let i = 0; i < 9; i++) { const sx = -130 + (i % 3) * 120 + (Math.floor(i / 3) % 2) * 40, sy = 240 + Math.floor(i / 3) * 100; c.fillStyle = C(0xFFFFFF, 0.75); c.fill(poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 7 : 16; return [sx + r * cos(a), sy + r * sen(a)]; }))); } }
      else { trazo(c, smooth([[-120, 200], [0, 236], [120, 200]]), C(0xFFFFFF, 0.85), 12); sh(c, smooth([[-46, 112], [0, 150], [46, 112]], true), lin(c, 0, 110, 0, 150, piel.map((k) => C(k))), { w: 5 }); }
      if (regazo) { const r = smooth([[-260, 520], [-200, 450], [0, 470], [200, 450], [260, 520], [230, 610], [0, 630], [-230, 610]], true); sh(c, r, lin(c, 0, 450, 0, 630, nina ? [C(0xFFC85A), C(0xE89030)] : [C(0x5B567C), C(0x2C2648)]), { w: 6.5 }); brillo(c, r, -100, 480, 140, 0.2); }
    }
    tr(c, 0, 100, 1, rot, () => {
      c.translate(0, -100);
      // orejas largas
      for (const sx of [-1, 1]) tr(c, sx * 52, -96, 1, sx * (10 + orejas) + 2.5 * sen(t * 2.2 + sx), () => {
        const o = smooth([[-34, 10], [-44, -120], [-26, -246], [0, -272], [26, -246], [44, -120], [34, 10]], true);
        sh(c, o, lin(c, 0, -270, 0, 10, piel.map((k) => C(k))), { w: 6.5 });
        c.fillStyle = lin(c, 0, -240, 0, 0, [C(0xF7A8BC), C(0xF08AA6)]); c.fill(smooth([[-16, -6], [-24, -120], [-12, -222], [0, -238], [12, -222], [24, -120], [16, -6]], true));
        if (nina && sx > 0) tr(c, 0, -60, 1, -20, () => { for (const k of [-1, 1]) sh(c, smooth([[0, 0], [k * 52, -34], [k * 58, 26]], true), lin(c, 0, -30, 0, 30, [C(0xFF8AA6), C(0xE0407A)]), { w: 5 }); sh(c, el(0, 0, 16), C(0xFF6F92), { w: 5 }); });
      });
      if (!nina) { trazo(c, smooth([[-118, -60], [-60, -118], [0, -128], [60, -118], [118, -60]]), OUT, 34); trazo(c, smooth([[-118, -60], [-60, -118], [0, -128], [60, -118], [118, -60]]), lin(c, -120, 0, 120, 0, [C(0x7CF0D8), C(0x2FB5A8)]), 22); }
      const f = smooth([[0, -128], [96, -106], [146, -26], [136, 62], [80, 118], [0, 132], [-80, 118], [-136, 62], [-146, -26], [-96, -106]], true);
      sh(c, f, rad(c, -40, -60, 260, piel.map((k) => C(k))), { w: 6.5, sombra: [6, 12, 0.3] }); brillo(c, f, -50, -70, 100, 0.45);
      for (const sx of [-1, 1]) { c.fillStyle = rad(c, sx * 88, 50, 40, [C(0xFF7E9A, rubor), C(0xFF7E9A, 0)]); c.fill(el(sx * 88, 50, 40)); }
      ojos(c, 54, -14, nina ? 40 : 34, nina ? 46 : 40, { mira, parp, pestanas: !nina });
      sh(c, smooth([[-16, 34], [0, 28], [16, 34], [0, 48]], true), C(0xF08AA6), { w: 4 }); linea(c, 0, 48, 0, 60, OUT, 5);
      for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) linea(c, sx * 36, 46 + k * 12, sx * 96, 36 + k * 22, C(0x8A6A5A, 0.55), 3);
      if (boca === 'sonrisa' || boca === 'risa') {
        const m = smooth(boca === 'risa' ? [[-34, 62], [0, 68], [34, 62], [24, 98], [0, 106], [-24, 98]] : [[-26, 62], [0, 66], [26, 62], [16, 84], [0, 88], [-16, 84]], true);
        sh(c, m, C(0x8A2430), { w: 5 }); c.save(); c.clip(m); c.fillStyle = '#fff'; c.fillRect(-14, 60, 13, 16); c.fillRect(1, 60, 13, 16); c.fillStyle = C(0xF27986); c.fill(el(0, boca === 'risa' ? 108 : 92, 18, 14)); c.restore();
      } else if (boca === 'plana') trazo(c, smooth([[-22, 70], [0, 67], [22, 70]]), OUT, 6);
      else if (boca === 'triste') trazo(c, smooth([[-24, 78], [0, 66], [24, 78]]), OUT, 6);
      else if (boca === 'o') sh(c, el(0, 76, 13, 16), C(0x8A2430), { w: 5 });
    });
    if (antesManos) antesManos();
    for (const [sx, m, codo] of [[-1, izq, codoI], [1, der, codoD]]) if (m) {
      const h = [sx * 150, 200];
      P.manga(c, h, codo || [(h[0] + m[0]) / 2 + sx * 40, (h[1] + m[1]) / 2 + 30], m, 56, lin(c, 0, Math.min(h[1], m[1]), 0, Math.max(h[1], m[1]) + 40, piel.map((k) => C(k))));
      P.pata(c, m[0], m[1], 38, { dedos: 1, rot: m[2] ?? 0, c1: piel[0], c2: piel[1] });
    }
  });
}
// ---------- el rompecabezas: la foto (sol, montaña y casita) aparece a medida que caen las fichas ----------
const ORDEN = [4, 0, 2, 6, 8, 1, 3, 5, 7];
function dibujoPuzzle(c, n) {
  c.fillStyle = lin(c, 0, -n * 1.5, 0, n * 1.5, [C(0x6FC8F5), C(0xBFE8FF), C(0xFFE8B0)]); c.fillRect(-n * 1.5, -n * 1.5, n * 3, n * 3);
  glow(c, n * 0.7, -n * 0.75, n * 0.9, 0xFFD27A, 0.7); sh(c, el(n * 0.7, -n * 0.75, n * 0.34), rad(c, n * 0.6, -n * 0.85, n * 0.5, [C(0xFFF2A8), C(0xFFB23E)]), { w: 6 });
  sh(c, smooth([[-n * 1.6, n * 1.6], [-n * 1.6, n * 0.3], [-n * 0.6, -n * 0.4], [n * 0.2, n * 0.4], [n * 1.0, -n * 0.1], [n * 1.6, n * 0.6], [n * 1.6, n * 1.6]], true), lin(c, 0, -n * 0.4, 0, n * 1.6, [C(0x7FD88A), C(0x2F9A5A)]), { w: 6 });
  sh(c, poly([[-n * 0.9, n * 0.9], [-n * 0.9, n * 0.45], [-n * 0.62, n * 0.18], [-n * 0.34, n * 0.45], [-n * 0.34, n * 0.9]]), C(0xFF8A7A), { w: 6 });
  sh(c, rr(-n * 0.7, n * 0.6, -n * 0.54, n * 0.9, 6), C(0x8A4B2A), { w: 4 });
}
function ficha(c, i, n) {
  const fx = (i % 3 - 1) * n, fy = (Math.floor(i / 3) - 1) * n, p = rr(fx - n / 2, fy - n / 2, fx + n / 2, fy + n / 2, n * 0.08);
  if (i % 3 < 2) L.unir(p, el(fx + n / 2, fy, n * 0.14)); if (Math.floor(i / 3) < 2) L.unir(p, el(fx, fy + n / 2, n * 0.14)); return p;
}
// (x,y) centro. puestas = cuántas fichas (0 a 9, con decimales para la que va cayendo). lado de cada ficha = n
function rompecabezas(c, x, y, s, puestas, { n = 150, rot = -4, ultima = null, t = 0 } = {}) {
  tr(c, x, y, s, rot, () => {
    sh(c, rr(-n * 1.62, -n * 1.62, n * 1.62, n * 1.62, 24), lin(c, 0, -n * 1.6, 0, n * 1.6, [C(0xFFF6E8), C(0xE8D2BE)]), { w: 7, sombra: [14, 24, 0.4] });
    for (let k = 0; k < 9; k++) { const i = ORDEN[k], p = ficha(c, i, n), q = cl(puestas - k);
      if (q < 1) { c.save(); c.setLineDash([16, 14]); trazo(c, p, C(0xB89A86, 0.8), 4); c.restore(); }
      if (q > 0) { const dx = (1 - q) * 260 * (i % 2 ? 1 : -1), dy = -(1 - q) * 380; c.save(); c.translate(dx, dy); c.rotate((1 - q) * 0.6); c.save(); c.clip(p); dibujoPuzzle(c, n); c.restore(); trazo(c, p, C(0x6A4A3A, 0.7), 4); c.restore(); }
    }
    if (ultima !== null && ultima > 0) { glow(c, 0, 0, n * 2.2, 0xFFE9A8, 0.6 * Math.max(0, 1 - ultima)); }
  });
}
// la ficha suelta en la mano (para cuando Caro la sostiene o la suelta)
function fichaSuelta(c, x, y, s, rot, n = 150) { tr(c, x, y, s, rot, () => { c.save(); c.translate(-n * 0, 0); const p = ficha(c, 4, n); c.translate(0, 0); c.save(); c.clip(p); dibujoPuzzle(c, n); c.restore(); trazo(c, p, OUT, 6); c.restore(); }); }
// ---------- cuaderno de la agenda, a mano ----------
function cuaderno(c, x, y, s, rot, t, marcas) {
  tr(c, x, y, s, rot, () => {
    const h = rr(-380, -470, 380, 470, 26); sh(c, h, lin(c, 0, -470, 0, 470, [C(0xFFFDF4), C(0xEFE4CC)]), { w: 8, sombra: [18, 28, 0.45] });
    for (let k = 0; k < 15; k++) linea(c, -330, -330 + k * 58, 340, -330 + k * 58, C(0x9EC4E8, 0.6), 3); linea(c, -260, -440, -260, 440, C(0xF08AA6, 0.7), 3);
    for (let k = 0; k < 10; k++) { trazo(c, el(-380, -420 + k * 92, 18, 26), OUT, 7); }
    text(c, 'Mañana', -230, -360, 58, { col: C(0x2C3E7A), f: 'PopS', al: 'l' });
    const fil = [['6:00', 'Laura'], ['7:00', '¿?'], ['8:00', 'grupo']];
    fil.forEach(([h1, n1], i) => { text(c, h1, -230, -230 + i * 116, 52, { col: C(0x2C3E7A), f: 'PopS', al: 'l' }); text(c, n1, -40, -230 + i * 116, 52, { col: C(0x3A2440), f: 'PopS', al: 'l' }); });
    // marcas que va haciendo: [segundo, tipo]
    for (const [a, tipo] of marcas) { const q = pr(t, a, a + 0.35); if (q <= 0) continue;
      if (tipo === 'tacha') { c.save(); c.setLineDash([360 * q, 900]); trazo(c, smooth([[-60, -250], [40, -236], [140, -256], [200, -240]]), C(0xE0407A, 0.85), 10); c.restore(); }
      if (tipo === 'cupo') text(c, '¿cupo?', 150, -110, 50, { col: C(0xE0407A), f: 'PopS', al: 'l' });
      if (tipo === 'clases') { text(c, 'Laura: ¿clases?', -230, 180, 52, { col: C(0xE0407A), f: 'PopS', al: 'l' }); }
      if (tipo === 'cuenta') { text(c, '3?  4?  2?', -230, 300, 52, { col: C(0x6A5A78), f: 'PopS', al: 'l' }); c.save(); c.setLineDash([520 * q, 900]); trazo(c, smooth([[-240, 300], [-60, 280], [140, 300]]), C(0x6A5A78, 0.8), 6); c.restore(); }
    }
  });
}
// tarjeta de la agenda del ayudante. mov = 0 a 1: Laura pasa de las 6 a las 7
function agenda(c, x, y, s, rot, mov, brilla = 0) {
  tr(c, x, y, s, rot, () => {
    sh(c, rr(-330, -300, 330, 300, 34), lin(c, 0, -300, 0, 300, [C(0xFFFDF8), C(0xF1E6D8)]), { w: 8, sombra: [16, 26, 0.45] });
    sh(c, rr(-330, -300, 330, -190, 34), lin(c, 0, -300, 0, -190, [C(0x4FD6C4), C(0x177E86)]), { w: 8 }); text(c, 'Mañana', 0, -226, 56);
    ['6:00', '7:00', '8:00'].forEach((h1, i) => { const yy = -110 + i * 130; text(c, h1, -280, yy + 18, 44, { col: C(0x3A2440), f: 'PopS', al: 'l' }); linea(c, -140, yy + 56, 290, yy + 56, C(0xD8C8B8), 3); });
    sh(c, rr(-120, 110, 290, 190, 22), lin(c, 0, 110, 0, 190, [C(0xC9B8EC), C(0x8E78CC)]), { w: 5 }); text(c, 'Clase grupal', 85, 166, 38, { f: 'PopS' });
    const yy = lerp(-150, -20, L.eio(mov));
    if (brilla > 0) glow(c, 85, yy + 40, 260, 0x7CF0B8, 0.7 * brilla);
    sh(c, rr(-120, yy, 290, yy + 80, 22), lin(c, 0, yy, 0, yy + 80, [C(0xFFC46A), C(0xE0607A)]), { w: 5, sombra: [6, 10, 0.35] }); text(c, 'Laura', 85, yy + 56, 40);
  });
}
module.exports = { coneja, rompecabezas, fichaSuelta, cuaderno, agenda, ojos, PIEL_CARO, PIEL_NINA };
