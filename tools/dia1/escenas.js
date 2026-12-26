// Las 10 escenas. Cada una es función del tiempo: con el mismo segundo sale siempre el mismo cuadro.
const L = require('./lib'), P = require('./personajes');
const { DUR, cuando } = require('./guion');
const { createCanvas, W, H, OUT, C, cl, pr, lerp, eo, ei, eio, back, spring, sen, cos, azar, lin, rad, rr, el, poly, smooth, curva, trazo, linea, sh, brillo, glow, tr, cam, text, insignia, chulo, fondo, polvo, vineta, rayos, onda, subtitulo } = L;
const { parpadea, pata, manga, lion, ayudante, gata, oveja, tel, globo, chat, frasco, brocha, manoClienta } = P;
const CORAL = [0xFF8A7A, 0xD62F62];
// ---------- fondos ----------
function fSalon(c) {
  const w = 1400, h = 2200;
  c.fillStyle = lin(c, 0, 0, 0, h, [C(0x232058), C(0x5A3485), C(0xC8557F), C(0xF7A57A)], [0, 0.32, 0.66, 1]); c.fillRect(0, 0, w, h);
  for (let k = 0; k < 9; k++) for (let j = 0; j < 14; j++) { c.fillStyle = C(0xFFFFFF, 0.03); c.fill(el(80 + k * 160 + (j % 2) * 80, 60 + j * 150, 26)); }
  // letrero de neón
  for (const [b, a] of [[40, 0.5], [16, 0.9]]) { c.save(); c.shadowColor = C(0xFF6FA8, a); c.shadowBlur = b; text(c, 'uñas', 330, 700, 170, { col: C(0xFFD6E6) }); c.restore(); }
  trazo(c, smooth([[150, 760], [330, 742], [520, 764]]), C(0xFF9CC4), 9);
  // espejo
  sh(c, el(1050, 760, 210), lin(c, 850, 560, 1250, 960, [C(0xC8F2F0), C(0x6FB4C6), C(0x3F5F92)]), { w: 22, out: C(0xFFC46A) });
  c.save(); c.clip(el(1050, 760, 210)); c.fillStyle = C(0xFFFFFF, 0.18); c.fill(poly([[900, 1000], [1110, 520], [1170, 520], [960, 1000]])); c.restore();
  for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7; glow(c, 1050 + 232 * cos(a), 760 + 232 * sen(a), 60, 0xFFE3A0, 0.6); c.fillStyle = C(0xFFF8DC); c.fill(el(1050 + 232 * cos(a), 760 + 232 * sen(a), 13)); }
  // repisas con esmaltes
  const cols = [0xFF6F8A, 0x4FD6C4, 0xFFC04A, 0x9A7BE8, 0xF0407A, 0x6FA8F5, 0xFF9A5A, 0x7FD88A];
  for (const y of [1010, 1220]) { sh(c, rr(110, y, 690, y + 26, 10), lin(c, 0, y, 0, y + 26, [C(0xFFE3C0), C(0xC98A6E)]), { w: 5 }); for (let k = 0; k < 7; k++) frasco(c, 160 + k * 80, y - 24, 0.95, cols[(k + (y > 1100 ? 3 : 0)) % 8]); }
  for (const [x, y] of [[250, 250], [720, 170], [1180, 250]]) { linea(c, x, 0, x, y, C(0x1A1440), 8); glow(c, x, y + 90, 320, 0xFFD8B0, 0.5); sh(c, smooth([[x - 80, y + 70], [x - 52, y + 12], [x, y - 8], [x + 52, y + 12], [x + 80, y + 70]], true), lin(c, 0, y, 0, y + 70, [C(0xFF8A9A), C(0xB02A66)]), { w: 6 }); c.fillStyle = C(0xFFF8DC); c.fill(el(x, y + 74, 22)); }
}
function salon(c, px = 0) { const im = fondo('salon', 700, 1100, (k) => { k.scale(0.5, 0.5); k.filter = 'blur(3px)'; fSalon(k); }); c.drawImage(im, -160 + px, -140, 1400, 2200); }
function mesa(c, y) {
  sh(c, rr(-200, y, 1280, 2300, 40), lin(c, 0, y, 0, y + 500, [C(0xFFF1E0), C(0xE8B99A), C(0xB9785F)]), { w: 8, sombra: [-10, 26, 0.35] });
  c.fillStyle = C(0xFFFFFF, 0.5); c.fill(rr(-200, y + 10, 1280, y + 22, 6));
}
const MSG = [['Hola, ¿hay cita hoy?', 0.35], ['¿O mañana?', 0.95], ['¿A qué hora abren?', 1.55], ['¿Holaaa?', 2.15]];
// puesto de trabajo de Mila: en caos (escena 1) o en calma (escena 6)
function puesto(c, t, { calma = false, t0 = 0 }) {
  const u = t - t0, resb = calma ? 0 : pr(t, 1.62, 1.85);
  const mir = calma ? [0.05 + 0.1 * sen(t), 0.75] : (u < 0.35 ? [0, 0.7] : [0.95, 0.35 + 0.2 * sen(t * 9)]);
  const pint = calma ? [1, 1, lerp(0.2, 1, pr(u, 0.2, 2.2)), lerp(0, 0.9, pr(u, 2.4, 4.6))] : [1, 1, 0.45, 0];
  const d = calma && u > 2.4 ? 1 : 0, a = calma ? sen(t * 3.6) : sen(t * 6) * (1 - resb);
  const [ux, uy] = d ? [158, -160] : [52, -216], S = 1.12, mx = 440, my = 1480;
  let bx = mx + (ux + 8 * a) * S, by = my + (uy - 60 + 34 * a) * S, br = 50 + 5 * a;
  if (resb > 0) { bx = lerp(bx, mx + 150 * S, eo(resb)); by = lerp(by, my + 70 * S, eo(resb)) + 10 * sen(t * 40) * (1 - pr(t, 1.85, 2.3)); br = lerp(50, 66, resb); }
  const gx = 500, gy = calma ? 915 : 900, gs = 1.32, G = (x, y, r) => [(x - gx) / gs, (y - gy) / gs, r];
  const ang = br * Math.PI / 180, hx = bx + sen(ang) * 190, hy = by - cos(ang) * 190;
  gata(c, gx, gy + 4 * sen(t * 2.4), gs, t, { ojos: mir, parp: calma ? 0.42 : (u > 0.35 ? 0 : 0.2), boca: calma ? 'sonrisa' : resb > 0.2 ? 'o' : 'mal', rot: calma ? 4 * sen(t * 1.6) : lerp(-3, 7, back(pr(u, 0.35, 0.65))) + 1.5 * sen(t * 11), ceja: calma ? 0 : 1, orejas: calma ? 0 : 14 * pr(u, 0.35, 0.5) });
  mesa(c, 1395);
  sh(c, rr(130, 1390, 170, 1440, 8), C(0xFFD6DC), { w: 6 }); frasco(c, 150, 1500, 1.35, CORAL[0], false);
  manoClienta(c, mx, my, S, -4, pint, CORAL, resb);
  // brazo que pinta, por encima de la mesa
  tr(c, gx, gy, gs, 0, () => { const m = G(hx, hy); manga(c, [150, 230], [(150 + m[0]) / 2 + 80, (230 + m[1]) / 2 + 20], m, 62, lin(c, 0, 200, 0, 420, [C(0xFFF7EA), C(0xDCC5B4)])); });
  brocha(c, bx, by, 1.25, br, CORAL[0]); pata(c, hx, hy, 52, { dedos: 1, rot: br - 70, c1: 0xDCCFF7, c2: 0xA894DC });
}
// ---------- 1. uñas a medias ----------
function s1(c, t) {
  const z = lerp(1.36, 1, eio(pr(t, 0, 1.15))) + 0.05 * pr(t, 1.2, 3), k = 9 * Math.max(0, 1 - Math.abs(t - 1.8) * 3);
  cam(c, lerp(500, 540, pr(t, 0, 1.1)) + k * sen(t * 71), lerp(1090, 960, eio(pr(t, 0, 1.15))) + k * sen(t * 63), z, -1 + 1.5 * sen(t * 1.1), () => {
    salon(c, 14 * sen(t * 0.6)); polvo(c, t);
    puesto(c, t, {});
    const vib = MSG.some(([, a]) => t > a && t < a + 0.32) ? 7 * sen(t * 120) : 0;
    tel(c, 868 + vib, 1370, 1.0, 9 + vib * 0.4, chat(c, t, 'Clienta nueva', MSG.map(([s, a]) => [s, a])), { halo: 0.55 });
    for (const [, a] of MSG) onda(c, 868, 1370, t, a, 0xFF9CB0, 3, 250);
    MSG.forEach(([, a], i) => { const p = back(pr(t, a, a + 0.25)); if (p > 0) tr(c, [985, 760, 1000, 800][i], [1080, 1040, 890, 860][i] + 8 * sen(t * 5 + i), p * [1, 0.86, 1.05, 1.2][i], [8, -9, 12, -6][i], () => { sh(c, el(0, 0, 56), rad(c, -16, -20, 90, [C(0xFF9A8A), C(0xE02E4E)]), { w: 6, sombra: [8, 14, 0.4] }); text(c, String(i + 1), 0, 25, 70); }); });
  });
  vineta(c, 0.42);
}
// ---------- 2. el calendario ----------
function hoja(c, tit, sub, colores) {
  const b = rr(-360, -330, 360, 400, 44); sh(c, b, lin(c, 0, -330, 0, 400, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 9, sombra: [22, 34, 0.45] });
  sh(c, rr(-360, -330, 360, -170, 44), lin(c, 0, -330, 0, -170, colores.map((k) => C(k))), { w: 9 }); c.fillStyle = C(colores[1]); c.fillRect(-358, -210, 716, 40); linea(c, -358, -170, 358, -170, OUT, 9);
  text(c, tit, 0, -222, 84); return sub;
}
function s2(c, t) {
  const tf = cuando('día uno') - 0.32, ta = cuando('ayudante') - 0.15, q = pr(t, tf, tf + 0.42), u = t - 3.02;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1F8C8A), C(0x2FB59A), C(0xFFD08A)]); c.fillRect(0, 0, W, H); rayos(c, 540, 1080, t, 0xFFFFFF, 0.1); polvo(c, t, 30, 5, 0xFFFFFF);
  const golpe = tf + 0.42, k = t > golpe ? 14 * Math.exp(-(t - golpe) * 7) : 0;
  cam(c, W / 2 + k * sen(t * 80), H / 2 + k * sen(t * 67), lerp(1.12, 1, eo(pr(u, 0, 0.6))) + 0.04 * pr(t, 4, 6.7), 1.3 * sen(t * 1.3), () => {
    lion(c, 560, lerp(1300, 700, back(pr(u, 0.1, 0.55), 1.2)), 1.5, t > golpe ? parpadea(t, 'celebrando') : 'feliz', { rot: 5 * sen(t * 2.6), izq: null, der: null });
    tr(c, 540, 1150, 1.12, 0, () => {
      if (q > 0) { hoja(c, 'HOY', '', [0xFF8A7A, 0xD62F62]); text(c, 'DÍA', 0, 20, 150, { col: C(0x3A2440) }); tr(c, 0, 235, 1 + 0.35 * Math.exp(-Math.max(0, t - golpe) * 6) * (t > golpe), 0, () => text(c, '1', 0, 120, 380, { col: lin(c, 0, -160, 0, 120, [C(0xFF8A7A), C(0xC92F6B)]) })); }
      if (q < 1) { c.save(); c.translate(0, -330 - 900 * ei(pr(q, 0.55, 1))); c.rotate(-0.25 * ei(q)); c.scale(1, Math.max(0.04, cos(q * 1.75))); c.translate(0, 330);
        hoja(c, 'ANTES', '', [0x8D88A8, 0x4B4866]);
        [['Contestar', -60], ['Anotar', 70], ['Se me pasó', 200], ['Perdón la demora', 330]].forEach(([s, y], i) => { text(c, s, 0, y, i === 3 ? 58 : 70, { col: C(0x6A5A78), f: 'PopS' }); const w = pr(t, 3.3 + i * 0.3, 3.5 + i * 0.3); if (w > 0) linea(c, -230, y - 20, -230 + 460 * w, y - 26, C(0xE0407A, 0.85), 10); }); c.restore(); }
      for (const x of [-190, 190]) { sh(c, el(x, -318, 20), C(0x3A2440), { w: 0 }); trazo(c, curva([x, -318], [x + 34, -400], [x, -430]), OUT, 24); trazo(c, curva([x, -318], [x + 34, -400], [x, -430]), C(0xD6DEEA), 13); }
    });
    for (const sx of [-1, 1]) pata(c, 540 + sx * 340, lerp(1500, 860, back(pr(u, 0.15, 0.6), 1.2)), 52, { dedos: 1 });
    ayudante(c, 850, 1510, 1.35 * spring(t - ta, 2.2, 7), t, { cara: t < ta + 1.1 && Math.floor(t * 7) % 2 ? 'hablando' : parpadea(t, 'feliz'), rot: 8 * sen(t * 4) });
    if (t > golpe) { const r = azar(9); for (let i = 0; i < 34; i++) { const a = r() * 6.28, v = 300 + r() * 800, d = t - golpe; if (d < 1.6) tr(c, 540 + cos(a) * v * d, 1050 + sen(a) * v * d + 620 * d * d, 1, d * 400 * (r() - 0.5), () => { c.fillStyle = C([0xFF6F8A, 0xFFD27A, 0x4FD6C4, 0xFFFFFF][i % 4], 1 - d / 1.6); c.fillRect(-13, -7, 26, 14); }); } }
  });
  vineta(c, 0.35, 0x06323A);
}
const paso = (c, n, t, t0) => insignia(c, String(n), 150, 600, 150, 0xFFD08A, 0xF0407A, spring(t - t0, 2.4, 8), -7 + 3 * sen(t * 2));
function chip(c, x, y, s, esc, cols, { tam = 50, w } = {}) { if (esc > 0) tr(c, x, y, esc, 0, () => { const ww = w || L.mide(c, s, tam) + tam * 1.4, b = rr(-ww / 2, -tam * 0.95, ww / 2, tam * 0.95, tam); sh(c, b, lin(c, 0, -tam, 0, tam, cols.map((k) => C(k))), { w: 7, sombra: [12, 20, 0.45] }); text(c, s, 0, tam * 0.35, tam); }); }
// ---------- 3. conectar ----------
function s3(c, t) {
  const tc = cuando('de tu negocio') - 0.1, on = pr(t, tc, tc + 0.12), k = t > tc ? 12 * Math.exp(-(t - tc) * 7) : 0;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1B1140), C(0x43308A), C(0x8A4BA8), C(0xF07F9A)], [0, 0.35, 0.7, 1]); c.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) trazo(c, curva([-40, 500 + i * 160], [540, 440 + i * 160 + 30 * sen(t + i)], [1120, 520 + i * 160]), C(0xFFFFFF, 0.05), 5);
  polvo(c, t, 30, 3);
  cam(c, W / 2 + k * sen(t * 77), H / 2 + k * sen(t * 61), lerp(1.1, 1, eo(pr(t, 6.75, 7.4))) + 0.05 * pr(t, 7, 10.6), 1.4 * sen(t * 1.2), () => {
    const px = lerp(1330, 706, eio(pr(t, 7.6, tc))) - 26 * Math.exp(-Math.max(0, t - tc) * 8) * (t > tc);
    // Lion empuja el conector
    lion(c, lerp(1250, 850, back(pr(t, 6.9, 7.5), 1.2)), 800 + 6 * sen(t * 3), 1.35, t > tc ? parpadea(t, 'feliz') : 'decidido', { rot: t > tc ? 5 * sen(t * 5) : -6, izq: [(px + 130 - 850) / 1.35, (1330 - 800) / 1.35], codoI: [-60, 330], der: t > tc ? [130, 60 + 14 * sen(t * 9)] : [96, 300] });
    trazo(c, smooth([[px + 170, 1330], [px + 330, 1370 + 20 * sen(t * 3)], [1000, 1650], [1200, 1700]]), OUT, 48); trazo(c, smooth([[px + 170, 1330], [px + 330, 1370 + 20 * sen(t * 3)], [1000, 1650], [1200, 1700]]), C(0xFFB04A), 30);
    const cx = 400; if (on) glow(c, cx, 1170, 700, 0x5FE8B0, 0.45);
    tel(c, cx, 1170, 1.72, -4 + 1.5 * sen(t * 1.6), (w, h) => {
      c.fillStyle = on ? lin(c, 0, 0, 0, h, [C(0x2FB59A), C(0x0F5A60)]) : lin(c, 0, 0, 0, h, [C(0x4B4866), C(0x231F3E)]); c.fillRect(0, 0, w, h);
      sh(c, rr(20, 22, w - 20, 82, 18), C(0xFFFFFF, on ? 0.95 : 0.25), { w: 0 }); text(c, 'Tu negocio', w / 2, 60, 25, { col: on ? C(0x0F5A60) : C(0xB8B2D0) });
      text(c, on ? 'Conectado' : 'Sin ayuda', w / 2, 352, 25, { f: 'PopS' });
      if (!on) { c.save(); c.globalAlpha = 0.55; trazo(c, el(w / 2, 205, 62), C(0xB8B2D0), 7); text(c, '?', w / 2, 236, 90, { col: C(0xB8B2D0) }); c.restore(); }
    });
    if (on) ayudante(c, cx + 6, 1160, 1.0 * spring(t - tc, 2.4, 7), t, { cara: Math.floor(t * 7) % 2 && t < tc + 0.9 ? 'hablando' : 'feliz' });
    // conector
    tr(c, px, 1330, 1, 0, () => { sh(c, rr(-92, -28, 10, -8, 5), C(0xD6DEEA), { w: 6 }); sh(c, rr(-92, 10, 10, 30, 5), C(0xD6DEEA), { w: 6 }); sh(c, rr(0, -66, 180, 68, 34), lin(c, 0, -66, 0, 68, [C(0xFFC46A), C(0xE0601A)]), { w: 8, sombra: [12, 18, 0.4] }); });
    pata(c, px + 128, 1330, 56, { dedos: 1, rot: -90 });
    if (t > tc) { const r = azar(4), d = t - tc; for (let i = 0; i < 26; i++) { const a = r() * 6.28, v = 300 + r() * 900, q = d / 0.7; if (q < 1) { const X = 630 + cos(a) * v * d, Y = 1330 + sen(a) * v * d; linea(c, X, Y, X - cos(a) * 46 * (1 - q), Y - sen(a) * 46 * (1 - q), C(i % 2 ? 0xFFF0C0 : 0x7CF0B8), 11 * (1 - q) + 1); } } onda(c, 630, 1330, t, tc, 0xFFE9A8, 3, 420); }
    chulo(c, 610, 800, 78, spring(t - tc - 0.2, 2.4, 8));
  });
  paso(c, 1, t, cuando('conecto') - 0.1); vineta(c, 0.4);
}
// ---------- 4. enseñarle ----------
function ficha(c, x, y, e, rot, tit, cols, filas) { if (e > 0) tr(c, x, y, e, rot, () => { const h = 130 + filas.length * 74; sh(c, rr(-330, -h / 2, 330, h / 2, 34), lin(c, 0, -h / 2, 0, h / 2, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 8, sombra: [16, 26, 0.45] }); sh(c, rr(-330, -h / 2, 330, -h / 2 + 98, 34), lin(c, 0, -h / 2, 0, -h / 2 + 98, cols.map((k) => C(k))), { w: 8 }); text(c, tit, 0, -h / 2 + 70, 56); filas.forEach(([a, b], i) => { const yy = -h / 2 + 160 + i * 74; text(c, a, -296, yy, 40, { al: 'l', f: 'PopS', col: C(0x3A2440) }); text(c, b, 296, yy, 40, { al: 'r', col: C(cols[1]) }); }); }); }
function s4(c, t) {
  const a = cuando('tus servicios') - 0.1, b = cuando('tus horarios') - 0.1, u = t - 10.65;
  salon(c, -30 - u * 14); c.fillStyle = C(0x1A0F33, 0.3); c.fillRect(0, 0, W, H); polvo(c, t, 26, 8);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.6))) + 0.04 * pr(t, 11, 14.4), 1.2 * sen(t * 1.3), () => {
    gata(c, 270, lerp(1900, 1370, back(pr(u, 0, 0.45), 1.1)), 1.05, t, { ojos: [0.7, -0.4], parp: t % 2.4 < 0.12 ? 1 : 0, boca: Math.floor(t * 6) % 2 ? 'risa' : 'sonrisa', rot: 4 * sen(t * 3), der: [250, -60 + 14 * sen(t * 5), 20], codoD: [250, 200] });
    const vuela = (t0, x, y, r) => { const p = eo(pr(t, t0, t0 + 0.34)); return [lerp(520, x, p), lerp(1330, y, p), 0.2 + 0.8 * back(pr(t, t0, t0 + 0.34)), lerp(-40, r, p)]; };
    for (const [t0, x, y, r, ...f] of [[a, 600, 790, -3, 'Servicios', [0xFF8A7A, 0xD62F62], [['Semipermanente', '1 h'], ['Pedicure', '45 min'], ['Retiro', '30 min']]], [b, 650, 1160, 3, 'Horarios', [0x4FD6C4, 0x14807A], [['Lun a sáb', '9 a 7'], ['Domingo', 'cerrado']]]]) if (t > t0) { const [X, Y, E, R] = vuela(t0, x, y, r); ficha(c, X, Y, E * 0.98, R + 0.8 * sen(t * 2 + x), ...f); if (t > t0 + 0.3) chulo(c, x + 300, y - 170, 46, spring(t - t0 - 0.35, 2.6, 8)); }
    const come = Math.max(Math.exp(-Math.abs(t - a - 0.4) * 9), Math.exp(-Math.abs(t - b - 0.4) * 9));
    ayudante(c, 800, 1540, 1.45 * back(pr(u, 0.15, 0.55)) * (1 + 0.1 * come), t, { cara: come > 0.3 ? 'celebrando' : Math.floor(t * 5) % 3 ? 'feliz' : 'neutral', rot: 6 * sen(t * 3.3), halo: 0.5 + 0.4 * come });
  });
  paso(c, 2, t, cuando('enseñas') - 0.1); vineta(c, 0.42);
}
// ---------- 5. probarlo ----------
function s5(c, t) {
  const tn = cuando('antes que nadie'), u = t - 14.45;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x0F4A5E), C(0x1F8C8A), C(0x9ADBB0)]); c.fillRect(0, 0, W, H); rayos(c, 700, 1100, t, 0xFFFFFF, 0.06); polvo(c, t, 26, 12, 0xFFFFFF);
  cam(c, W / 2, H / 2, lerp(1.12, 1, eo(pr(u, 0, 0.5))) + 0.04 * pr(t, 15, 17.4), -1 + 1.4 * sen(t * 1.4), () => {
    const bien = t > tn + 0.5;
    gata(c, 270, lerp(1700, 1230, back(pr(u, 0, 0.4), 1.1)), 1.18, t, { ojos: [0.85, 0.25], parp: bien ? 0.1 : 0.3, ceja: bien ? 0 : 1, boca: bien ? 'risa' : 'plana', rot: bien ? 6 * sen(t * 6) : -5, der: [215, 250 + 8 * sen(t * 22) * (t < 15.6), 10], codoD: [240, 330] });
    tel(c, 730, 1160, 1.78, 5 + 1.2 * sen(t * 1.5), chat(c, t, 'Tú, de prueba', [['Hola, ¿hay cita mañana?', 14.55], ['¡Hola! Sí: 10:00 o 3:30. ¿Cuál te sirve?', 14.9, 1], ['A las 10:00', 15.4], ['¡Listo! 10:00', 15.75, 1]]), { halo: 0.35 });
    const e = back(pr(t, tn + 0.42, tn + 0.67)); if (t > tn + 0.42) tr(c, 600, 1590, lerp(2.2, 1, e), -8, () => { const b = rr(-300, -84, 300, 84, 26); sh(c, b, lin(c, 0, -84, 0, 84, [C(0x7CF0A0), C(0x1F9A54)]), { w: 9, sombra: [14, 22, 0.45] }); trazo(c, rr(-282, -66, 282, 66, 18), C(0xFFFFFF, 0.7), 5); text(c, 'PROBADO', 0, 36, 100); });
  });
  paso(c, 3, t, cuando('pruebas') - 0.1); vineta(c, 0.38, 0x04282A);
}
// ---------- 6. entra una clienta y Mila sigue pintando ----------
function s6(c, t) {
  const td = cuando('una clienta') - 0.05, ts = cuando('sigues') - 0.1;
  const q = eio(pr(t, ts - 0.35, ts + 0.45)), z = lerp(1.24, 1.0, q) + 0.04 * pr(t, 21, 22.4);
  cam(c, lerp(650, 540, q), lerp(1110, 960, q), z, 1.1 * sen(t * 1.1), () => {
    salon(c, 14 * sen(t * 0.5)); polvo(c, t); puesto(c, t, { calma: true, t0: 17.4 });
    const vib = t > td && t < td + 0.35 ? 5 * sen(t * 120) : 0;
    tel(c, 868 + vib, 1370, 1.0, 9, chat(c, t, 'Clienta nueva', [['Hola, ¿tienes cita mañana?', td], ['¡Hola! Claro que sí', ts + 0.3, 1]]), { halo: 0.5 });
    onda(c, 868, 1370, t, td, 0x9CF5C8, 3, 300);
    ayudante(c, 985, lerp(1560, 1130, back(pr(t, td + 0.3, td + 0.65))), 0.98 * back(pr(t, td + 0.3, td + 0.65)), t, { cara: t > ts ? (Math.floor(t * 7) % 2 ? 'hablando' : 'guino_h') : 'feliz', rot: 7 * sen(t * 4) });
    if (t > ts) for (let i = 0; i < 4; i++) { const d = ((t - ts) * 0.6 + i / 4) % 1; c.save(); c.globalAlpha = Math.min(1, 3 * (1 - d)) * Math.min(1, d * 6); text(c, '♪', 250 + i * 60 + 30 * sen(d * 6 + i), 800 - 230 * d, 70, { col: C(0xFFE3A0), borde: 10 }); c.restore(); }
  });
  vineta(c, 0.42);
}
// ---------- 7. dos horas y la cita anotada ----------
function s7(c, t) {
  const t2 = cuando('ofrece') - 0.05, ta = cuando('la cita') - 0.12, u = t - 22.4;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x2A1550), C(0x6A3AA0), C(0xE0608A), C(0xFFB97A)], [0, 0.35, 0.72, 1]); c.fillRect(0, 0, W, H); rayos(c, 540, 1050, t, 0xFFFFFF, 0.05); polvo(c, t, 30, 15);
  cam(c, W / 2, H / 2, lerp(1.14, 1, eo(pr(u, 0, 0.6))) + 0.05 * pr(t, 23, 26.4), 1.3 * sen(t * 1.2), () => {
    oveja(c, 215, lerp(1900, 1420, back(pr(u, 0.05, 0.5), 1.1)), 0.82, t, { ojos: [0.8, -0.4], parp: t % 2.1 < 0.12 ? 1 : 0, boca: t > t2 ? 'sonrisa' : 'o', rot: 5 * sen(t * 2.6) });
    tel(c, 610, 1060 + 6 * sen(t * 1.8), 1.95, 3 + sen(t * 1.3), chat(c, t, 'Clienta nueva', [['Hola, ¿tienes cita mañana?', 20], ['¡Hola! Sí. ¿Cuál te sirve?', 22.75, 1], ['A las 3:30', t2 + 1.25], ['Listo, te espero mañana a las 3:30', ta - 0.35, 1]], 16.5), { halo: 0.35 });
    [['10:00', -1], ['3:30', 1]].forEach(([s, k], i) => { const e = back(pr(t, t2 + i * 0.16, t2 + 0.25 + i * 0.16)) * (1 - pr(t, ta - 0.12, ta)), el_ = i === 1 && t > t2 + 1.2; tr(c, 690 + k * 165, 1500, e * (el_ ? 1.14 : 1), k * 4, () => { if (el_) glow(c, 0, 0, 260, 0x5FE88A, 0.7); sh(c, rr(-150, -78, 150, 78, 40), lin(c, 0, -78, 0, 78, (el_ ? [0x7CF0A0, 0x1F9A54] : [0xFFB65C, 0xF0741F]).map((q) => C(q))), { w: 8, sombra: [14, 22, 0.45] }); text(c, s, 0, 32, 88); }); });
    ayudante(c, 930, 800, 1.05 * back(pr(u, 0.2, 0.6)), t, { cara: Math.floor(t * 7) % 2 && t < ta ? 'hablando' : 'feliz', rot: 6 * sen(t * 3) });
    if (t > ta) { const e = eio(pr(t, ta, ta + 0.42)), Y = lerp(1150, 1500, e), zz = lerp(0.4, 1.06, e) * (1 + 0.1 * sen(pr(t, ta + 0.42, ta + 0.6) * Math.PI)); glow(c, 540, Y, 520 * zz, 0x5FE88A, 0.45);
      tr(c, 540, Y, zz, lerp(16, -3, e), () => { sh(c, rr(-430, -128, 430, 128, 42), lin(c, 0, -128, 0, 128, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 9, sombra: [18, 30, 0.5] }); sh(c, rr(-430, -128, -180, 128, 42), lin(c, 0, -128, 0, 128, CORAL.map((k) => C(k))), { w: 9 }); text(c, '3:30', -305, 10, 82); text(c, 'mañana', -305, 66, 42, { f: 'PopS' }); text(c, 'Cita anotada', -146, -8, 66, { al: 'l', col: C(0x3A2440) }); text(c, 'Clienta nueva · Uñas', -146, 58, 42, { al: 'l', f: 'PopS', col: C(0x8A6244) }); chulo(c, 402, -112, 58, spring(t - ta - 0.45, 2.6, 8)); }); }
  });
  vineta(c, 0.42);
}
// ---------- 8. lo raro te lo pasa a ti ----------
function s8(c, t) {
  const tr_ = cuando('algo raro') - 0.15, tp = cuando('te lo pasa') - 0.05, u = t - 26.4, q = eio(pr(t, tp, tp + 0.55));
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x16305E), C(0x2F6FA8), C(0x7FC8C8)]); c.fillRect(0, 0, W, H); rayos(c, 540, 900, -t, 0xFFFFFF, 0.05); polvo(c, t, 26, 18, 0xFFFFFF);
  cam(c, W / 2, H / 2, lerp(1.12, 1, eo(pr(u, 0, 0.5))) + 0.04 * pr(t, 27, 30), 1.3 * sen(t * 1.4), () => {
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
// ---------- 9. cierras y mañana ya está en orden ----------
function fNoche(c) {
  const w = 1400, h = 2200, r = azar(6);
  c.fillStyle = lin(c, 0, 0, 0, h, [C(0x0B1030), C(0x24306E), C(0x6A4A9A), C(0xD0708F)], [0, 0.4, 0.75, 1]); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { c.fillStyle = C(0xFFF6D8, 0.3 + r() * 0.7); c.fill(el(r() * w, r() * 1100, 1 + r() * 3.4)); }
  glow(c, 1080, 640, 420, 0xFFF0C0, 0.7); c.fillStyle = C(0xFFF6DC); c.fill(el(1080, 640, 96)); c.fillStyle = C(0xEAD9B0, 0.6); c.fill(el(1050, 610, 18)); c.fill(el(1110, 670, 26));
  let x = -20; while (x < w) { const a = 110 + r() * 130, y = 1250 - r() * 260; c.fillStyle = C(0x141A45); c.fillRect(x, y, a, h); for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) if (r() > 0.55) { c.fillStyle = C(0xFFD98A, 0.75); c.fillRect(x + 16 + i * 40, y + 26 + j * 56, 18, 26); } x += a + 8; }
}
function s9(c, t) {
  const tm = cuando('mañana'), tn = cuando('nombres') - 0.35, u = t - 29.95;
  c.drawImage(fondo('noche', 1400, 2200, fNoche), -160 + 12 * sen(t * 0.5), -140);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.7))) + 0.05 * pr(t, 31, 34.3), 1.1 * sen(t * 1.1), () => {
    const sube = eio(pr(t, tm - 0.45, tm + 0.1));
    // fachada con la cortina que baja
    tr(c, 540, lerp(1160, 2700, sube), 1, 0, () => { sh(c, rr(-400, -430, 400, 700, 20), lin(c, 0, -430, 0, 700, [C(0xFF9AA0), C(0xB0407A)]), { w: 10, sombra: [10, 30, 0.5] }); c.fillStyle = C(0xFFE9B0); c.fillRect(-320, -230, 640, 930); glow(c, 0, 100, 520, 0xFFE0A0, 0.6); const y = lerp(-230, 640, eo(pr(t, 30.2, 31.3))); c.save(); c.beginPath(); c.rect(-320, -230, 640, y + 230); c.clip(); for (let k = 0; k < 20; k++) { c.fillStyle = lin(c, 0, y - 48 - k * 48, 0, y - k * 48, [C(0xE9EEF6), C(0x8D98B0)]); c.fillRect(-320, y - 48 - k * 48, 640, 45); } c.restore(); linea(c, -320, y, 320, y, OUT, 12); sh(c, rr(-340, -390, 340, -250, 30), C(0x3A1E50), { w: 8 }); text(c, 'uñas', 0, -290, 110, { col: C(0xFFC4DC) }); });
    gata(c, lerp(850, 250, sube), lerp(1330, 1670, sube) + 6 * sen(t * 3), lerp(1.0, 0.98, sube), t, { ojos: sube > 0.5 ? [0.7, -0.6] : [-0.6, 0], parp: sube > 0.5 ? (t % 2 < 0.12 ? 1 : 0.12) : 0.45, boca: sube > 0.5 ? 'risa' : 'sonrisa', rot: 4 * sen(t * 2.4), izq: sube < 0.5 ? [-215, 60, -10] : null, codoI: [-290, 220] });
    const e = back(pr(t, tm - 0.25, tm + 0.12), 1.2);
    if (t > tm - 0.25) tr(c, 580, 1080, e, 2 + 0.7 * sen(t * 2), () => {
      sh(c, rr(-400, -430, 400, 420, 48), lin(c, 0, -430, 0, 420, [C(0xFFFDF8), C(0xF1DFCB)]), { w: 9, sombra: [22, 36, 0.55] }); sh(c, rr(-400, -430, 400, -310, 48), lin(c, 0, -430, 0, -310, [C(0xFFB04A), C(0xE0601A)]), { w: 9 }); text(c, 'Agenda de mañana', 0, -350, 62);
      [['9:00', 'Nube', 'Semipermanente', 0x7F9BE8, 0x3A4AA0], ['10:30', 'Copito', 'Pedicure', 0x4FD6C4, 0x14807A], ['3:30', 'Clienta nueva', 'Uñas', 0xFF8A7A, 0xD62F62], ['5:00', 'Luna', 'Retiro', 0xB79BF0, 0x6A48B0]].forEach(([h, n, s, c1, c2], i) => {
        const y = -222 + i * 164, p = back(pr(t, tn + i * 0.24, tn + 0.26 + i * 0.24)); text(c, h, -292, y + 16, 50, { col: C(0x5B3420) });
        if (p > 0) tr(c, 90, y, p, 0, () => { const b = rr(-285, -68, 285, 68, 28); if (i === 2) glow(c, 0, 0, 380, 0xFFB0A0, 0.6); sh(c, b, lin(c, 0, -68, 0, 68, [C(c1), C(c2)]), { w: 6, sombra: [8, 12, 0.35] }); brillo(c, b, -170, -60, 220, 0.25); text(c, n, -256, -4, 50, { al: 'l' }); text(c, s, -256, 42, 36, { al: 'l', f: 'PopS', col: C(0xFFFFFF, 0.88) }); });
        else { c.strokeStyle = C(0xD9BFA0); c.lineWidth = 4; c.setLineDash([14, 12]); c.stroke(rr(-195, y - 60, 375, y + 60, 26)); c.setLineDash([]); }
      });
    });
    ayudante(c, 945, 585, 0.95 * back(pr(t, tm + 0.15, tm + 0.5)), t, { cara: 'feliz', rot: 7 * sen(t * 3) });
  });
  vineta(c, 0.45, 0x050818);
}
// ---------- 10. cierre ----------
function s10(c, t) {
  const tg = cuando('guía'), u = t - 34.3; salon(c, 20); rayos(c, 540, 1000, t);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.7))) + 0.04 * pr(t, 35, 39.4), 0.8 * sen(t * 1.2), () => {
    polvo(c, t, 40, 11);
    lion(c, 545 + 6 * sen(t * 2), 810 + 8 * sen(t * 3), 1.4, tg < t && t < tg + 0.5 ? 'guino_h' : t < 38 && Math.floor(t * 7) % 2 ? 'hablando' : 'feliz', { rot: 4 * sen(t * 2.6), izq: [-150, 170 + 12 * sen(t * 4)], der: [152, 60 + 20 * sen(t * 9)] });
    gata(c, 270, lerp(1900, 1270, back(pr(u, 0.1, 0.55), 1.1)) + 6 * sen(t * 2.6), 0.9, t, { ojos: [0.3, -0.1], parp: t % 2.3 < 0.12 ? 1 : 0, boca: 'risa', rot: 4 * sen(t * 3), izq: [-190, 90 + 14 * sen(t * 7), -10], codoI: [-270, 240] });
    oveja(c, 840, lerp(1950, 1330, back(pr(u, 0.35, 0.8), 1.1)) + 5 * sen(t * 2 + 1), 0.64, t, { ojos: [-0.4, 0], parp: (t + 1) % 2.6 < 0.12 ? 1 : 0, rot: -4 * sen(t * 2.4), capa: [0xFFC46A, 0xB0601A] });
    const s = back(pr(t, tg - 0.25, tg + 0.05));
    if (s > 0) { glow(c, 540, 1600, 620, 0xFF7A9A, 0.5); tr(c, 540, 1600, s * (1 + 0.015 * sen(t * 6)), -1.5, () => {
      sh(c, rr(-450, -92, 450, 92, 92), lin(c, 0, -92, 0, 92, [C(0xFFFFFF), C(0xF6E8D8)]), { w: 8, sombra: [18, 30, 0.5] });
      c.save(); c.clip(el(-358, 0, 64)); c.fillStyle = C(0xFFC4DC); c.fill(el(-358, 0, 64)); gata(c, -358, 14, 0.36, t, { cuerpo: false, boca: 'sonrisa' }); c.restore();
      const n = Math.floor(cl((t - tg + 0.1) * 12, 0, 4)), g = 'GUÍA'.slice(0, n); let w = text(c, g, -270, 24, 66, { al: 'l', col: C(0xD62F62) });
      const td = cuando('negocio', 1) - 0.5, neg = t > td ? ['hago uñas', 'tengo una barbería', 'tengo un spa'][Math.floor(cl((t - td) / 1.25, 0, 2))] : '';
      if (neg) { const m = Math.floor(cl((t < td + 2.5 ? (t - td) % 1.25 : t - td - 2.5) * 22, 0, neg.length)); w += 22 + text(c, neg.slice(0, m), -270 + w + 22, 18, 40, { al: 'l', f: 'PopS', col: C(0x3A2416) }); }
      if (Math.floor(t * 2.6) % 2) { c.fillStyle = C(0xD62F62); c.fillRect(-270 + w + 8, -36, 6, 70); }
    }); }
  });
  vineta(c, 0.35);
}
// ---------- montaje ----------
const ESC = [[0, 3.02, s1], [3.02, 6.75, s2], [6.75, 10.65, s3], [10.65, 14.45, s4], [14.45, 17.4, s5], [17.4, 22.4, s6], [22.4, 26.4, s7], [26.4, 29.95, s8], [29.95, 34.3, s9], [34.3, DUR + 1, s10]];
const TRANS = ['', 'zoom', 'lado', 'lado', 'lado', 'zoom', 'zoom', 'arriba', 'arriba', 'zoom'], D = 0.15;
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
