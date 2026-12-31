// "A mano vs con ayudante": 14 escenas (versión 2: abre con el gancho "Mientras pintabas"), cada una función del tiempo (mismo segundo, mismo cuadro).
// Reusa el dibujo de tools/dia1 (lib y personajes: Lion, Mila, la oveja, el ayudante, el celular) y trae su propio guion.
const L = require('../dia1/lib'), P = require('../dia1/personajes');
const { DUR, PARTES, cuando } = require('./guion');
const { createCanvas, W, H, OUT, C, cl, pr, lerp, eo, ei, eio, back, spring, sen, cos, azar, lin, rad, rr, el, poly, smooth, curva, trazo, linea, sh, brillo, glow, tr, cam, mide, text, insignia, chulo, fondo, polvo, vineta, rayos, onda } = L;
const { parpadea, pata, manga, lion, ayudante, gata, oveja, tel, globo, chat, frasco, brocha, manoClienta } = P;
// Corrimiento de tiempo: cada escena se escribió con sus segundos de la versión 1; `en(f, d)` la corre d segundos y
// cu() devuelve el segundo de una palabra visto desde dentro de esa escena.
let DESP = 0;
const cu = (palabra, n) => cuando(palabra, n) - DESP;
const en = (f, d) => (c, t) => { DESP = d; try { f(c, t - d); } finally { DESP = 0; } };
const CORAL = [0xFF8A7A, 0xD62F62], ROJO = 0xFF3B4E, AZUL = 0x3FA9FF, VERDE = [0x7CF0A0, 0x1F9A54];

// ---------- textos de neón y fondos ----------
// texto que brilla como un letrero: entra con resorte desde e (0 a 1)
function neon(c, s, x, y, tam, col, e = 1, rot = 0, parpadeo = 0) {
  if (e <= 0.01) return;
  const a = parpadeo ? (Math.floor(parpadeo * 23) % 7 === 0 ? 0.55 : 1) : 1;
  tr(c, x, y, e, rot, () => {
    c.save(); c.globalAlpha = a;
    for (const [b, k] of [[70, 0.55], [34, 0.8], [12, 1]]) { c.save(); c.shadowColor = C(col, k); c.shadowBlur = b; text(c, s, 0, tam * 0.35, tam, { col: C(0xFFFFFF, 0.95) }); c.restore(); }
    text(c, s, 0, tam * 0.35, tam, { col: lin(c, 0, -tam * 0.4, 0, tam * 0.4, [C(0xFFFFFF), C(col)]) });
    c.restore();
  });
}
// telón negro como el estudio del reel, con un foco
function telon(c, t, col = 0xFFFFFF) {
  c.fillStyle = '#07060C'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 18; i++) { const x = i * 64 + 10 * sen(t * 0.6 + i); c.fillStyle = lin(c, x, 0, x + 64, 0, [C(0x000000, 0.5), C(0x2A2238, 0.55), C(0x000000, 0.5)]); c.fillRect(x, 0, 64, H); }
  glow(c, 540, 980, 760, col, 0.16);
}
function salon(c, px = 0) {
  const im = fondo('salon-amano', 700, 1100, (k) => {
    k.scale(0.5, 0.5); k.filter = 'blur(3px)';
    k.fillStyle = lin(k, 0, 0, 0, 2200, [C(0x232058), C(0x5A3485), C(0xC8557F), C(0xF7A57A)], [0, 0.32, 0.66, 1]); k.fillRect(0, 0, 1400, 2200);
    for (let a = 0; a < 9; a++) for (let j = 0; j < 14; j++) { k.fillStyle = C(0xFFFFFF, 0.03); k.fill(el(80 + a * 160 + (j % 2) * 80, 60 + j * 150, 26)); }
    for (const [b, al] of [[40, 0.5], [16, 0.9]]) { k.save(); k.shadowColor = C(0xFF6FA8, al); k.shadowBlur = b; text(k, 'uñas', 330, 700, 170, { col: C(0xFFD6E6) }); k.restore(); }
    const cols = [0xFF6F8A, 0x4FD6C4, 0xFFC04A, 0x9A7BE8, 0xF0407A, 0x6FA8F5, 0xFF9A5A];
    for (const y of [1010, 1220]) { sh(k, rr(110, y, 690, y + 26, 10), lin(k, 0, y, 0, y + 26, [C(0xFFE3C0), C(0xC98A6E)]), { w: 5 }); for (let i = 0; i < 7; i++) frasco(k, 160 + i * 80, y - 24, 0.95, cols[(i + (y > 1100 ? 3 : 0)) % 7]); }
    for (const [x, y] of [[250, 250], [720, 170], [1180, 250]]) { linea(k, x, 0, x, y, C(0x1A1440), 8); glow(k, x, y + 90, 320, 0xFFD8B0, 0.5); k.fillStyle = C(0xFFF8DC); k.fill(el(x, y + 74, 22)); }
  });
  c.drawImage(im, -160 + px, -140, 1400, 2200);
}
function fNoche(c) {
  const w = 1400, h = 2200, r = azar(6);
  c.fillStyle = lin(c, 0, 0, 0, h, [C(0x0B1030), C(0x24306E), C(0x6A4A9A), C(0xD0708F)], [0, 0.4, 0.75, 1]); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { c.fillStyle = C(0xFFF6D8, 0.3 + r() * 0.7); c.fill(el(r() * w, r() * 1100, 1 + r() * 3.4)); }
  glow(c, 1080, 640, 420, 0xFFF0C0, 0.7); c.fillStyle = C(0xFFF6DC); c.fill(el(1080, 640, 96));
  let x = -20; while (x < w) { const a = 110 + r() * 130, y = 1250 - r() * 260; c.fillStyle = C(0x141A45); c.fillRect(x, y, a, h); for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) if (r() > 0.55) { c.fillStyle = C(0xFFD98A, 0.75); c.fillRect(x + 16 + i * 40, y + 26 + j * 56, 18, 26); } x += a + 8; }
}
function mesa(c, y) { sh(c, rr(-200, y, 1280, 2300, 40), lin(c, 0, y, 0, y + 500, [C(0xFFF1E0), C(0xE8B99A), C(0xB9785F)]), { w: 8, sombra: [-10, 26, 0.35] }); c.fillStyle = C(0xFFFFFF, 0.5); c.fill(rr(-200, y + 10, 1280, y + 22, 6)); }
// Mila pintándole las uñas a una clienta (sin el accidente de la brocha del día 1)
function puesto(c, t, { calma = false } = {}) {
  const mir = calma ? [0.05 + 0.1 * sen(t), 0.75] : [0.95, 0.35 + 0.2 * sen(t * 9)];
  const a = calma ? sen(t * 3.6) : sen(t * 6), S = 1.12, mx = 440, my = 1480;
  const bx = mx + (52 + 8 * a) * S, by = my + (-276 + 34 * a) * S, br = 50 + 5 * a;
  const gx = 500, gy = 900, gs = 1.32, ang = br * Math.PI / 180, hx = bx + sen(ang) * 190, hy = by - cos(ang) * 190;
  gata(c, gx, gy + 4 * sen(t * 2.4), gs, t, { ojos: mir, parp: calma ? 0.42 : 0, boca: calma ? 'sonrisa' : 'mal', rot: calma ? 4 * sen(t * 1.6) : 4 + 1.5 * sen(t * 11), ceja: calma ? 0 : 1, orejas: calma ? 0 : 14 });
  mesa(c, 1395);
  frasco(c, 150, 1500, 1.35, CORAL[0], false);
  manoClienta(c, mx, my, S, -4, [1, 1, 0.45 + 0.2 * pr(t % 6, 0, 6), 0], CORAL);
  tr(c, gx, gy, gs, 0, () => { const m = [(hx - gx) / gs, (hy - gy) / gs]; manga(c, [150, 230], [(150 + m[0]) / 2 + 80, (230 + m[1]) / 2 + 20], m, 62, lin(c, 0, 200, 0, 420, [C(0xFFF7EA), C(0xDCC5B4)])); });
  brocha(c, bx, by, 1.25, br, CORAL[0]); pata(c, hx, hy, 52, { dedos: 1, rot: br - 70, c1: 0xDCCFF7, c2: 0xA894DC });
}
// tarjeta blanca con encabezado de color
function tarjeta(c, x0, y0, x1, y1, cab, cols) { sh(c, rr(x0, y0, x1, y1, 44), lin(c, 0, y0, 0, y1, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 9, sombra: [22, 34, 0.5] }); sh(c, rr(x0, y0, x1, y0 + 118, 44), lin(c, 0, y0, 0, y0 + 118, cols.map((k) => C(k))), { w: 9 }); text(c, cab, (x0 + x1) / 2, y0 + 82, 62); }
function chip(c, x, y, s, esc, cols, { tam = 56, rot = 0 } = {}) { if (esc > 0.01) tr(c, x, y, esc, rot, () => { const ww = mide(c, s, tam) + tam * 1.4, b = rr(-ww / 2, -tam * 0.95, ww / 2, tam * 0.95, tam); sh(c, b, lin(c, 0, -tam, 0, tam, cols.map((k) => C(k))), { w: 7, sombra: [12, 20, 0.45] }); text(c, s, 0, tam * 0.35, tam); }); }
function reloj(c, x, y, r, horas, minutos, col = 0xFFFFFF) {
  sh(c, el(x, y, r), rad(c, x - r * 0.3, y - r * 0.4, r * 1.6, [C(0xFFFDF8), C(0xE6D6C8)]), { w: r * 0.08, sombra: [r * 0.1, r * 0.15, 0.45] });
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; linea(c, x + cos(a) * r * 0.78, y + sen(a) * r * 0.78, x + cos(a) * r * 0.9, y + sen(a) * r * 0.9, OUT, r * 0.05); }
  const ah = (horas / 12) * 2 * Math.PI - Math.PI / 2, am = (minutos / 60) * 2 * Math.PI - Math.PI / 2;
  linea(c, x, y, x + cos(ah) * r * 0.5, y + sen(ah) * r * 0.5, OUT, r * 0.1); linea(c, x, y, x + cos(am) * r * 0.75, y + sen(am) * r * 0.75, C(0xD62F62), r * 0.06); c.fillStyle = OUT; c.fill(el(x, y, r * 0.08));
}
function confeti(c, t, t0, x, y, semilla = 9) { const d = t - t0; if (d <= 0 || d > 1.6) return; const r = azar(semilla); for (let i = 0; i < 34; i++) { const a = r() * 6.28, v = 300 + r() * 800; tr(c, x + cos(a) * v * d, y + sen(a) * v * d + 620 * d * d, 1, d * 400 * (r() - 0.5), () => { c.fillStyle = C([0xFF6F8A, 0xFFD27A, 0x4FD6C4, 0xFFFFFF][i % 4], 1 - d / 1.6); c.fillRect(-13, -7, 26, 14); }); } }
const habla = (t, ini, fin, base = 'feliz') => (t > ini && t < fin && Math.floor(t * 7) % 2 ? 'hablando' : parpadea(t, base));

// ---------- 0. gancho: mientras pintabas, alguien quería cita ----------
// Primer cuadro ya en movimiento: el celular vibra con "¿Cupo hoy?", la cámara se abre y Lion sube grande señalándolo.
function s0(c, t) {
  const q = eio(pr(t, 0, 1.3)), vib = (t % 0.7) < 0.28 ? 7 * sen(t * 120) : 0, k = 8 * Math.max(0, 1 - t * 2.5);
  cam(c, lerp(760, 590, q) + k * sen(t * 71), lerp(1330, 1120, q) + k * sen(t * 63), lerp(1.5, 1.04, q) + 0.03 * pr(t, 1.3, 3.1), -2 + 1.5 * sen(t * 1.1), () => {
    salon(c, 12 * sen(t * 0.6)); polvo(c, t); puesto(c, t);
    tel(c, 860 + vib, 1240, 1.25, 8 + vib * 0.4, chat(c, t, 'Clienta nueva', [['¿Cupo hoy?', -0.4], ['¿Hola?', 1.7]], 24), { halo: 0.7 });
    for (const a of [0, 0.7, 1.4, 2.1]) onda(c, 860, 1240, t, a, 0xFF9CB0, 3, 300);
    lion(c, 960, lerp(1790, 1660, back(pr(t, 0, 0.55), 1.3)), 1.25, t > 0.9 && t < 2.6 && Math.floor(t * 7) % 2 ? 'hablando' : 'sorprendido', { rot: -6 + 3 * sen(t * 4), izq: [-150, -40 + 10 * sen(t * 9)], codoI: [-190, 150], der: null });
  });
  vineta(c, 0.42);
}
// ---------- 1. ¿huecos en tu agenda? es que agendas a mano ----------
function s1(c, t) {
  const tm = cu('mano') - 0.05, k = t > tm ? 14 * Math.exp(-(t - tm) * 7) : 0;
  cam(c, W / 2 + k * sen(t * 80), H / 2 + k * sen(t * 67), lerp(1.18, 1, eio(pr(t, 0, 1.2))) + 0.04 * pr(t, 1.2, 4.1), -1 + 1.2 * sen(t * 1.1), () => {
    salon(c, 12 * sen(t * 0.6)); c.fillStyle = C(0x140A24, 0.35); c.fillRect(0, 0, W, H); polvo(c, t);
    gata(c, 175, 1560 + 6 * sen(t * 2.2), 0.9, t, { ojos: [0.8, -0.5], parp: 0.15, boca: 'mal', ceja: 1, rot: -4 + 2 * sen(t * 2), der: [220, -40 + 10 * sen(t * 4), 20], codoD: [250, 200] });
    tr(c, 640, 1060, 1, 2 + 0.7 * sen(t * 1.6), () => {
      tarjeta(c, -360, -430, 360, 430, 'Agenda de hoy', [0x8D88A8, 0x4B4866]);
      [['9:00', 'Copito'], ['10:30', ''], ['12:00', ''], ['2:00', 'Luna'], ['4:00', ''], ['5:30', '']].forEach(([h, n], i) => {
        const y = -250 + i * 118; text(c, h, -250, y + 16, 44, { col: C(0x5B3420) });
        if (n) { sh(c, rr(-150, y - 46, 320, y + 46, 22), lin(c, 0, y - 46, 0, y + 46, [C(0x7F9BE8), C(0x3A4AA0)]), { w: 5 }); text(c, n, -120, y + 16, 44, { al: 'l' }); }
        else { const p = 0.5 + 0.5 * sen(t * 5 + i); c.strokeStyle = C(ROJO, 0.55 + 0.4 * p); c.lineWidth = 6; c.setLineDash([16, 12]); c.stroke(rr(-150, y - 46, 320, y + 46, 22)); c.setLineDash([]); text(c, 'libre', 85, y + 14, 38, { col: C(ROJO, 0.6 + 0.4 * p), f: 'PopS' }); }
      });
    });
    neon(c, 'A MANO', 680, 1680, 150, ROJO, back(pr(t, tm - 0.1, tm + 0.2)), -6, t);
  });
  vineta(c, 0.45);
}
// ---------- 2. estás pintando y contestas tres horas después ----------
function s2(c, t) {
  const tt = cu('tres horas') - 0.1, u = t - 4.14, vib = (t % 0.9) < 0.3 ? 6 * sen(t * 120) : 0;
  cam(c, lerp(560, 540, pr(u, 0, 1)), lerp(1050, 960, eio(pr(u, 0, 0.8))), lerp(1.2, 1, eio(pr(u, 0, 0.8))), 1.1 * sen(t * 1.1), () => {
    salon(c, 14 * sen(t * 0.6)); polvo(c, t); puesto(c, t);
    tel(c, 868 + vib, 1370, 1.0, 9 + vib * 0.4, chat(c, t, 'Clienta nueva', [['¿Cupo hoy?', 3.9], ['¿Hola?', 4.0], ['¿Holaaa?', 5.0]]), { halo: 0.55 });
    onda(c, 868, 1370, t, 5.0, 0xFF9CB0, 3, 250);
    // reloj que corre: tres horas en un segundo
    const g = pr(t, tt - 0.3, tt + 0.9), e = back(pr(t, tt - 0.5, tt - 0.2));
    if (e > 0) { tr(c, 830, 860, e, 0, () => reloj(c, 0, 0, 120, 1 + 3 * g, (g * 180) % 60)); neon(c, '+3 horas', 880, 1060, 72, ROJO, back(pr(t, tt + 0.2, tt + 0.45)), 4, t); }
  });
  vineta(c, 0.42);
}
// ---------- 3. y ella ya agendó en otro lado ----------
function s3(c, t) {
  const to = cu('otro lado') - 0.1, u = t - 7.82;
  telon(c, t, ROJO); polvo(c, t, 22, 4, 0xFFC0C0, 0.3);
  cam(c, W / 2, H / 2, lerp(1.12, 1, eo(pr(u, 0, 0.6))) + 0.04 * pr(t, 8.4, 11.2), 1.2 * sen(t * 1.3), () => {
    tel(c, 380, 1130, 1.9, -4 + sen(t * 1.4), chat(c, t, 'Clienta nueva', [['¿Cupo hoy?', 7.6], ['¡Hola! Sí, tengo a las 4', 8.0, 1], ['Ya agendé en otro lado', to - 0.25]], 16), { halo: 0.25 });
    const sal = eio(pr(t, to + 0.2, to + 1.4));
    oveja(c, lerp(850, 1350, sal), 1350 + 10 * Math.abs(sen(t * 9)) * (sal > 0 && sal < 1), 0.7, t, { ojos: [0.9, 0], parp: (t % 2.3) < 0.12 ? 1 : 0, boca: 'o', rot: 6 * sen(t * 9) * (sal > 0) });
    neon(c, 'en otro lado', 600, 1720, 96, ROJO, back(pr(t, to, to + 0.3)), -4, t);
  });
  vineta(c, 0.4, 0x200008);
}
// ---------- 4. ¿me equivoco? ----------
function s4(c, t) {
  const te = cu('equivoco') - 0.25, u = t - 11.25;
  telon(c, t, ROJO);
  cam(c, W / 2, H / 2, lerp(1.25, 1.05, eo(pr(u, 0, 1.6))), 0, () => {
    lion(c, 540, 820 + 4 * sen(t * 2), 1.7, t > te && t < te + 0.9 && Math.floor(t * 7) % 2 ? 'hablando' : 'decidido', { izq: [-40, 300], der: [40, 300], codoI: [-120, 300], codoD: [120, 300] });
    neon(c, '¿Me equivoco?', 540, 1560, 132, ROJO, back(pr(t, te, te + 0.3)), -2, t);
  });
  vineta(c, 0.5, 0x000000);
}
// ---------- 5. ahora, el mismo día, con un ayudante ----------
function s5(c, t) {
  const ta = cu('ayudante') - 0.15, u = t - 12.93, barre = eio(pr(u, 0, 0.5));
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x0B1E4A), C(0x1F5FA8), C(0x4FD6C4)]); c.fillRect(0, 0, W, H); rayos(c, 540, 1100, t, 0xFFFFFF, 0.07); polvo(c, t, 30, 5, 0xFFFFFF);
  c.fillStyle = '#07060C'; c.fillRect(W * barre, 0, W * (1 - barre), H);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.6))) + 0.04 * pr(t, 13.5, 16.6), 1.2 * sen(t * 1.3), () => {
    lion(c, 270, lerp(1600, 960, back(pr(u, 0.1, 0.55), 1.2)), 1.3, habla(t, 13.1, 16.4), { rot: 4 * sen(t * 2.6), izq: [-100, 300], der: [150, 80 + 14 * sen(t * 6)] });
    neon(c, 'El mismo día', 700, 730, 78, AZUL, back(pr(u, 0.2, 0.5)), 3);
    const s = spring(t - ta, 2.2, 7); glow(c, 720, 1330, 520 * s, 0x7CF0E0, 0.5); ayudante(c, 720, 1330, 1.9 * s, t, { cara: habla(t, ta, ta + 1.1), rot: 8 * sen(t * 4) });
    neon(c, 'con ayudante', 600, 1750, 100, AZUL, back(pr(t, ta + 0.1, ta + 0.4)), -3);
  });
  vineta(c, 0.38, 0x041A2E);
}
// ---------- 6. a las 9 de la noche responde al instante ----------
function s6(c, t) {
  const tn = cu('nueve') - 0.1, ti = cu('responde') - 0.15, u = t - 16.61;
  c.drawImage(fondo('noche-amano', 1400, 2200, fNoche), -160 + 12 * sen(t * 0.5), -140);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.7))) + 0.05 * pr(t, 17, 20.8), 1.1 * sen(t * 1.1), () => {
    neon(c, '9:00 p. m.', 330, 780, 100, AZUL, back(pr(t, tn, tn + 0.3)), -3);
    tel(c, 560, 1250, 1.85, 4 + sen(t * 1.3), chat(c, t, 'Clienta nueva', [['Hola, ¿tienes cita mañana?', tn + 0.4], ['¡Hola! Sí. ¿10:00 o 3:30?', ti + 0.1, 1]], 16.5), { halo: 0.4 });
    onda(c, 560, 1250, t, tn + 0.4, 0x9CF5C8, 3, 300);
    ayudante(c, 900, 900, 1.0 * back(pr(t, ti - 0.2, ti + 0.15)), t, { cara: habla(t, ti, ti + 1.4), rot: 7 * sen(t * 4) });
    chip(c, 540, 1760, 'Al instante', back(pr(t, ti + 0.3, ti + 0.6)), VERDE, { tam: 62, rot: -3 });
  });
  vineta(c, 0.45, 0x050818);
}
// ---------- 7. ofrece dos horas y la cita queda en tu agenda ----------
function s7(c, t) {
  const t2 = cu('dos horas') - 0.05, ta = cu('queda') - 0.1, u = t - 20.79;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x2A1550), C(0x6A3AA0), C(0xE0608A), C(0xFFB97A)], [0, 0.35, 0.72, 1]); c.fillRect(0, 0, W, H); rayos(c, 540, 1050, t, 0xFFFFFF, 0.05); polvo(c, t, 30, 15);
  cam(c, W / 2, H / 2, lerp(1.14, 1, eo(pr(u, 0, 0.6))) + 0.05 * pr(t, 21, 25.4), 1.3 * sen(t * 1.2), () => {
    oveja(c, 215, lerp(1900, 1420, back(pr(u, 0.05, 0.5), 1.1)), 0.82, t, { ojos: [0.8, -0.4], parp: t % 2.1 < 0.12 ? 1 : 0, boca: t > t2 ? 'sonrisa' : 'o', rot: 5 * sen(t * 2.6) });
    tel(c, 610, 1000 + 6 * sen(t * 1.8), 1.8, 3 + sen(t * 1.3), chat(c, t, 'Clienta nueva', [['¿Tienes cita mañana?', 20.8], ['Sí: 10:00 o 3:30', t2 + 0.1, 1], ['A las 3:30', t2 + 1.2], ['Listo, te espero a las 3:30', ta - 0.3, 1]], 16.5), { halo: 0.35 });
    [['10:00', -1], ['3:30', 1]].forEach(([s, k], i) => { const e = back(pr(t, t2 + i * 0.16, t2 + 0.25 + i * 0.16)) * (1 - pr(t, ta - 0.12, ta)), elegido = i === 1 && t > t2 + 1.15; tr(c, 690 + k * 165, 1500, e * (elegido ? 1.14 : 1), k * 4, () => { if (elegido) glow(c, 0, 0, 260, 0x5FE88A, 0.7); sh(c, rr(-150, -78, 150, 78, 40), lin(c, 0, -78, 0, 78, (elegido ? VERDE : [0xFFB65C, 0xF0741F]).map((q) => C(q))), { w: 8, sombra: [14, 22, 0.45] }); text(c, s, 0, 32, 88); }); });
    ayudante(c, 930, 760, 1.0 * back(pr(u, 0.2, 0.6)), t, { cara: habla(t, 21, ta), rot: 6 * sen(t * 3) });
    if (t > ta) {
      const e = eio(pr(t, ta, ta + 0.42)), Y = lerp(1150, 1520, e), zz = lerp(0.4, 1.06, e) * (1 + 0.1 * sen(pr(t, ta + 0.42, ta + 0.6) * Math.PI)); glow(c, 540, Y, 520 * zz, 0x5FE88A, 0.45);
      tr(c, 540, Y, zz, lerp(16, -3, e), () => { sh(c, rr(-430, -128, 430, 128, 42), lin(c, 0, -128, 0, 128, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 9, sombra: [18, 30, 0.5] }); sh(c, rr(-430, -128, -180, 128, 42), lin(c, 0, -128, 0, 128, CORAL.map((k) => C(k))), { w: 9 }); text(c, '3:30', -305, 10, 82); text(c, 'mañana', -305, 66, 42, { f: 'PopS' }); text(c, 'En tu agenda', -146, -8, 66, { al: 'l', col: C(0x3A2440) }); text(c, 'Clienta nueva · Uñas', -146, 58, 42, { al: 'l', f: 'PopS', col: C(0x8A6244) }); chulo(c, 402, -112, 58, spring(t - ta - 0.45, 2.6, 8)); });
      confeti(c, t, ta + 0.42, 540, 1450);
    }
  });
  vineta(c, 0.42);
}
// ---------- 8. el día antes le recuerda la cita ----------
function campana(c, x, y, s, t, t0) { const mv = t > t0 ? 22 * Math.exp(-(t - t0) * 3) * sen((t - t0) * 30) : 0; tr(c, x, y, s, mv, () => { glow(c, 0, 0, 260, 0xFFD27A, 0.5); sh(c, smooth([[-110, 80], [-90, -20], [-60, -90], [0, -120], [60, -90], [90, -20], [110, 80]], true), lin(c, 0, -120, 0, 80, [C(0xFFE08A), C(0xE09A1A)]), { w: 8, sombra: [12, 18, 0.4] }); sh(c, rr(-130, 70, 130, 104, 16), C(0xE09A1A), { w: 7 }); sh(c, el(12 * sen((t - t0) * 30) * (t > t0), 128, 26), C(0xC0701A), { w: 6 }); }); }
function s8(c, t) {
  const tr_ = cu('recuerda') - 0.15, u = t - 25.47;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x0F4A5E), C(0x1F8C8A), C(0x9ADBB0)]); c.fillRect(0, 0, W, H); rayos(c, 700, 1100, t, 0xFFFFFF, 0.06); polvo(c, t, 26, 12, 0xFFFFFF);
  cam(c, W / 2, H / 2, lerp(1.12, 1, eo(pr(u, 0, 0.5))) + 0.04 * pr(t, 26, 28.6), -1 + 1.4 * sen(t * 1.4), () => {
    chip(c, 540, 760, 'Un día antes', back(pr(u, 0.15, 0.45)), [0x4FD6C4, 0x14807A], { tam: 64, rot: -3 });
    campana(c, 300, 1120, 1.2 * back(pr(u, 0.3, 0.6)), t, tr_);
    tel(c, 720, 1260, 1.6, 5 + sen(t * 1.5), chat(c, t, 'Clienta nueva', [['Te recuerdo tu cita de mañana a las 3:30', tr_ + 0.1, 1], ['¡Gracias! Allá estoy', tr_ + 1.1]], 16.5), { halo: 0.35 });
    oveja(c, 260, lerp(2100, 1650, back(pr(t, tr_ + 0.9, tr_ + 1.3), 1.1)), 0.62, t, { ojos: [0.6, -0.5], parp: t % 2 < 0.12 ? 1 : 0, rot: 6 * sen(t * 3) });
  });
  vineta(c, 0.38, 0x04282A);
}
// ---------- 9. ¿algo raro? te lo pasa a ti ----------
function s9(c, t) {
  const tr_ = cu('raro') - 0.15, tp = cu('te lo pasa') - 0.05, u = t - 28.65, q = eio(pr(t, tp, tp + 0.55));
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x16305E), C(0x2F6FA8), C(0x7FC8C8)]); c.fillRect(0, 0, W, H); rayos(c, 540, 900, -t, 0xFFFFFF, 0.05); polvo(c, t, 26, 18, 0xFFFFFF);
  cam(c, W / 2, H / 2, lerp(1.12, 1, eo(pr(u, 0, 0.5))) + 0.04 * pr(t, 29, 31.6), 1.3 * sen(t * 1.4), () => {
    const rie = t > tp + 0.55;
    ayudante(c, lerp(540, 925, q), lerp(1350, 770, q), lerp(2.0, 1.15, q) * back(pr(u, -0.25, 0.2)), t, { cara: t < tp ? (t > tr_ + 0.2 ? 'sorprendido' : 'neutral') : 'guino_h', rot: t < tp ? -7 + 3 * sen(t * 7) : 5 * sen(t * 3) });
    if (t > tr_ + 0.3 && t < tp + 0.2) for (let i = 0; i < 3; i++) text(c, '?', 300 + i * 240, 1090 - 26 * sen(t * 5 + i) - (i === 1 ? 50 : 0), 130 * back(pr(t, tr_ + 0.3 + i * 0.1, tr_ + 0.55 + i * 0.1)) + 1, { col: C(0xFFD27A), borde: 20 });
    gata(c, 400, lerp(2350, 1290, back(pr(t, tp - 0.05, tp + 0.4), 1.1)), 1.4, t, { ojos: rie ? [0.3, -0.8] : [0.4, -0.9], parp: rie && t % 1.1 < 0.35 ? 1 : 0, boca: rie ? 'risa' : 'o', rot: rie ? 6 * sen(t * 9) : 0, izq: [-190, 60 + 8 * sen(t * 8), -10], der: [205, 40 + 8 * sen(t * 8 + 1), 10], codoI: [-270, 230], codoD: [285, 220] });
    const e = back(pr(t, tr_, tr_ + 0.28)), y = lerp(760, 880, q) - 150 * sen(q * Math.PI);
    if (t > tr_) tr(c, lerp(540, 420, q), y, lerp(1, 0.84, q) * e, lerp(-3, -5, q) + 1.5 * sen(t * 3), () => { const b = rr(-440, -118, 440, 118, 56); L.unir(b, poly(q < 0.5 ? [[60, 90], [30, 196], [180, 100]] : [[-60, 90], [10, 190], [100, 100]])); sh(c, b, lin(c, 0, -118, 0, 118, [C(0xFFFFFF), C(0xE8F0FF)]), { w: 9, sombra: [16, 28, 0.45] }); text(c, '¿Haces uñas de', 0, -18, 74, { col: C(0x2A1A3A) }); text(c, 'dinosaurio?', 0, 66, 82, { col: C(0x1F9A54) }); });
    chip(c, 540, 1690, 'Esta te la dejo a ti', back(pr(t, tp + 0.55, tp + 0.8)), [0xFF8A7A, 0xC92F6B], { tam: 58 });
  });
  vineta(c, 0.4, 0x06182E);
}
// ---------- 10. 96 mensajes en una semana ----------
function s10(c, t) {
  const tn = cu('noventa') - 0.1, ts = cu('semana') - 0.2, u = t - 31.58;
  telon(c, t, AZUL); polvo(c, t, 30, 21, 0xBFE4FF, 0.35);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.6))) + 0.05 * pr(t, 32, 37.5), 1.0 * sen(t * 1.2), () => {
    chip(c, 540, 760, 'Un estudio de pilates', back(pr(u, 0.15, 0.45)), [0x4FD6C4, 0x14807A], { tam: 58, rot: -2 });
    const n = Math.round(96 * eo(pr(t, tn, tn + 1.3)));
    insignia(c, String(n), 540, 1150, 330, 0x9CD8FF, AZUL, spring(u - 0.45, 2.2, 8), -3 + 2 * sen(t * 2));
    neon(c, 'mensajes', 540, 1450, 110, AZUL, back(pr(t, tn + 0.6, tn + 0.9)), 2);
    neon(c, 'en 7 días', 540, 1640, 96, 0x7CF0A0, back(pr(t, ts, ts + 0.3)), -3);
    if (t > tn + 1.3) chulo(c, 860, 980, 64, spring(t - tn - 1.3, 2.6, 8));
    confeti(c, t, tn + 1.3, 540, 1150, 4);
  });
  vineta(c, 0.45, 0x000814);
}
// ---------- 11. no necesitas más horas: que no se escape nadie ----------
function s11(c, t) {
  const tq = cu('escape') - 0.3, u = t - 37.51, apaga = eio(pr(t, tq - 0.2, tq + 0.5));
  // izquierda: a mano (gris); derecha: con ayudante (color)
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x2A2A33), C(0x45444F)]); c.fillRect(0, 0, W / 2, H);
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x0B1E4A), C(0x1F5FA8), C(0x4FD6C4)]); c.fillRect(W / 2, 0, W / 2, H); rayos(c, 810, 1100, t, 0xFFFFFF, 0.06);
  cam(c, W / 2, H / 2, lerp(1.08, 1, eo(pr(u, 0, 0.6))) + 0.03 * pr(t, 38, 41.9), 0, () => {
    text(c, 'A mano', 270, 760, 70, { col: C(0xC9C6D6) }); neon(c, 'Con ayudante', 810, 760, 64, AZUL, back(pr(u, 0.2, 0.5)));
    gata(c, 270, 1270, 0.9, t, { ojos: [0.8, 0.5], parp: 0.5, boca: 'mal', ceja: 1, rot: -6 + 2 * sen(t * 1.5) });
    reloj(c, 270, 1760, 90, 9 + (t * 2) % 12, (t * 300) % 60);
    gata(c, 810, 1270, 0.9, t, { ojos: [-0.3, -0.2], parp: t % 2.3 < 0.12 ? 1 : 0, boca: 'risa', rot: 5 * sen(t * 3) });
    ayudante(c, 960, 1720, 0.85, t, { cara: parpadea(t, 'feliz'), rot: 6 * sen(t * 3) });
    c.fillStyle = C(0x000000, 0.6 * apaga); c.fillRect(0, 0, W / 2, H);
    neon(c, 'que no se escape nadie', 540, 940, 66, 0x7CF0A0, back(pr(t, tq, tq + 0.3)), -2);
  });
  linea(c, W / 2, 620, W / 2, H, C(0xFFFFFF, 0.6), 6);
  vineta(c, 0.38);
}
// ---------- 12. trabajo con pocos negocios a la vez ----------
function tienda(c, x, y, s, e, nombre, col) { if (e > 0.01) tr(c, x, y, s * e, 0, () => { sh(c, rr(-120, -60, 120, 130, 18), lin(c, 0, -60, 0, 130, [C(0xFFFDF8), C(0xE6D6C8)]), { w: 7, sombra: [10, 16, 0.4] }); for (let i = 0; i < 4; i++) { c.fillStyle = C(i % 2 ? 0xFFFFFF : col); c.fill(poly([[-130 + i * 65, -60], [-65 + i * 65, -60], [-65 + i * 65, -10], [-130 + i * 65, -10]])); } trazo(c, rr(-130, -60, 130, -10, 10), OUT, 7); sh(c, rr(-40, 40, 40, 130, 8), C(0x8A6244), { w: 6 }); text(c, nombre, 0, 200, 40, { f: 'PopS' }); }); }
function s12(c, t) {
  const tp = cu('pocos') - 0.15, u = t - 41.94;
  salon(c, -20 - u * 10); c.fillStyle = C(0x1A0F33, 0.45); c.fillRect(0, 0, W, H); polvo(c, t, 26, 8);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.6))) + 0.04 * pr(t, 42.4, 45.4), 1.1 * sen(t * 1.3), () => {
    lion(c, 540, lerp(1400, 820, back(pr(u, 0.05, 0.45), 1.2)), 1.3, habla(t, 42.1, 45.2), { rot: 3 * sen(t * 2.4), izq: [-60, 210], codoI: [-150, 300], der: [150, 120 + 10 * sen(t * 5)] });
    [['Uñas', 0xFF8A7A], ['Barbería', 0x3FA9FF], ['Consultorio', 0x7CF0A0]].forEach(([n, col], i) => tienda(c, 220 + i * 320, 1500 + 10 * sen(t * 2 + i), 0.95, back(pr(t, tp + i * 0.2, tp + 0.3 + i * 0.2)), n, col));
    chip(c, 540, 1810, 'Pocos negocios a la vez', back(pr(t, tp + 0.7, tp + 1.0)), [0xFFB04A, 0xE0601A], { tam: 56, rot: -2 });
  });
  vineta(c, 0.42);
}
// ---------- 13. cierre ----------
function s13(c, t) {
  const tg = cu('guía'), u = t - 45.37; salon(c, 20); rayos(c, 540, 1000, t);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.7))) + 0.04 * pr(t, 46, DUR), 0.8 * sen(t * 1.2), () => {
    polvo(c, t, 40, 11);
    lion(c, 545 + 6 * sen(t * 2), 810 + 8 * sen(t * 3), 1.4, tg < t && t < tg + 0.5 ? 'guino_h' : t < 48.9 && Math.floor(t * 7) % 2 ? 'hablando' : 'feliz', { rot: 4 * sen(t * 2.6), izq: [-150, 170 + 12 * sen(t * 4)], der: [152, 60 + 20 * sen(t * 9)] });
    gata(c, 270, lerp(1900, 1270, back(pr(u, 0.1, 0.55), 1.1)) + 6 * sen(t * 2.6), 0.9, t, { ojos: [0.3, -0.1], parp: t % 2.3 < 0.12 ? 1 : 0, boca: 'risa', rot: 4 * sen(t * 3), izq: [-190, 90 + 14 * sen(t * 7), -10], codoI: [-270, 240] });
    oveja(c, 840, lerp(1950, 1330, back(pr(u, 0.35, 0.8), 1.1)) + 5 * sen(t * 2 + 1), 0.64, t, { ojos: [-0.4, 0], parp: (t + 1) % 2.6 < 0.12 ? 1 : 0, rot: -4 * sen(t * 2.4), capa: [0xFFC46A, 0xB0601A] });
    const s = back(pr(t, tg - 0.25, tg + 0.05));
    if (s > 0) { glow(c, 540, 1600, 620, 0xFF7A9A, 0.5); tr(c, 540, 1600, s * (1 + 0.015 * sen(t * 6)), -1.5, () => {
      sh(c, rr(-450, -92, 450, 92, 92), lin(c, 0, -92, 0, 92, [C(0xFFFFFF), C(0xF6E8D8)]), { w: 8, sombra: [18, 30, 0.5] });
      c.save(); c.clip(el(-358, 0, 64)); c.fillStyle = C(0xFFC4DC); c.fill(el(-358, 0, 64)); gata(c, -358, 14, 0.36, t, { cuerpo: false, boca: 'sonrisa' }); c.restore();
      const n = Math.floor(cl((t - tg + 0.1) * 12, 0, 4)); let w = text(c, 'GUÍA'.slice(0, n), -270, 24, 66, { al: 'l', col: C(0xD62F62) });
      const td = cu('negocio', 1) - 0.5, neg = t > td ? ['hago uñas', 'tengo una barbería', 'tengo un spa'][Math.floor(cl((t - td) / 1.25, 0, 2))] : '';
      if (neg) { const m = Math.floor(cl((t < td + 2.5 ? (t - td) % 1.25 : t - td - 2.5) * 22, 0, neg.length)); w += 22 + text(c, neg.slice(0, m), -270 + w + 22, 18, 40, { al: 'l', f: 'PopS', col: C(0x3A2416) }); }
      if (Math.floor(t * 2.6) % 2) { c.fillStyle = C(0xD62F62); c.fillRect(-270 + w + 8, -36, 6, 70); }
    }); }
  });
  vineta(c, 0.35);
}
// ---------- subtítulos por palabra (los de dia1, con este guion) ----------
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
// ---------- montaje ----------
const ESC = [[0, 3.09, s0], [3.09, 5.77, en(s2, -1.05)], [5.77, 8.70, en(s3, -2.05)], [8.70, 12.13, en(s1, 8.70)], [12.13, 13.81, en(s4, 0.88)], [13.81, 17.49, en(s5, 0.88)], [17.49, 21.67, en(s6, 0.88)], [21.67, 26.35, en(s7, 0.88)], [26.35, 29.53, en(s8, 0.88)], [29.53, 32.46, en(s9, 0.88)], [32.46, 38.39, en(s10, 0.88)], [38.39, 42.82, en(s11, 0.88)], [42.82, 46.25, en(s12, 0.88)], [46.25, DUR + 1, en(s13, 0.88)]];
const TRANS = ['', 'zoom', 'lado', 'zoom', 'zoom', 'lado', 'zoom', 'lado', 'arriba', 'arriba', 'zoom', 'lado', 'zoom', 'zoom'], D = 0.15;
let capa;
function cuadro(c, t) {
  const i = ESC.findIndex(([a, b]) => a <= t && t < b), [a, b, f] = ESC[i];
  let tipo, q = 0, entra = false;
  if (i > 0 && t < a + D) { tipo = TRANS[i]; q = 1 - (t - a) / D; entra = true; } else if (i + 1 < ESC.length && t > b - D) { tipo = TRANS[i + 1]; q = 1 - (b - t) / D; }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none';
  if (!tipo) f(c, t);
  else {
    capa ||= createCanvas(W, H); const k = capa.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); f(k, t); const g = ei(q);
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.save(); if (g > 0.02) c.filter = `blur(${(tipo === 'zoom' ? 12 : 16) * g}px)`;
    if (tipo === 'zoom') { const z = entra ? 1 + 0.45 * g : 1 + 1.1 * g; c.drawImage(capa, W / 2 - W * z / 2, H / 2 - H * z / 2, W * z, H * z); c.filter = 'none'; c.fillStyle = C(0xFFF0E0, 0.55 * g); c.fillRect(0, 0, W, H); }
    else { const s = (entra ? 1 : -1) * g, v = tipo === 'arriba'; c.drawImage(capa, v ? 0 : s * W * 0.95, v ? s * H * 0.75 : 0); c.save(); if (v) { c.translate(0, s > 0 ? s * H * 0.75 : 2 * H + s * H * 0.75); c.scale(1, -1); } else { c.translate(s > 0 ? s * W * 0.95 : 2 * W + s * W * 0.95, 0); c.scale(-1, 1); } c.drawImage(capa, 0, 0); c.restore(); }
    c.restore();
  }
  subtitulo(c, t);
}
module.exports = { cuadro, ESC };
