// Las 12 escenas de "Mami, ¿jugamos?". Cada una es función del tiempo: el mismo segundo da siempre el mismo cuadro.
const L = require('./lib'), P = require('../dia1/personajes'), Y = require('./personajes');
const { cuando } = require('./guion');
const { W, H, OUT, C, cl, pr, lerp, eo, ei, eio, back, spring, sen, cos, azar, lin, rad, rr, el, poly, smooth, curva, trazo, linea, sh, brillo, glow, tr, cam, text, insignia, chulo, fondo, polvo, vineta, onda, subtitulo, gris } = L;
const { parpadea, lion, ayudante, tel, globo, chat } = P;
const { coneja, rompecabezas, fichaSuelta, cuaderno, agenda } = Y;
// ---------- fondo: la sala de noche (ventana con luna, lámpara, balón y colchoneta de pilates) ----------
function fSala(c, calida = 1) {
  const w = 1400, h = 2200;
  c.fillStyle = lin(c, 0, 0, 0, h, [C(0x1C1A4A), C(0x3E2C6E), C(0x8A4F7E), C(0xE89A7A)], [0, 0.3, 0.6, 1]); c.fillRect(0, 0, w, h);
  for (let k = 0; k < 8; k++) linea(c, 120 + k * 170, 0, 120 + k * 170, 1250, C(0xFFFFFF, 0.025), 40);
  // ventana
  sh(c, rr(110, 330, 560, 900, 30), lin(c, 0, 330, 0, 900, [C(0x0E1638), C(0x2A3A7A)]), { w: 18, out: C(0xF6E3C6) });
  sh(c, el(430, 470, 58), rad(c, 410, 450, 80, [C(0xFFFBE6), C(0xF6E3A0)]), { w: 0 }); glow(c, 430, 470, 220, 0xFFF3C0, 0.4);
  const r = azar(3); for (let i = 0; i < 26; i++) { c.fillStyle = C(0xFFFFFF, 0.4 + r() * 0.6); c.fill(el(140 + r() * 400, 360 + r() * 500, 2 + r() * 4)); }
  linea(c, 335, 330, 335, 900, C(0xF6E3C6), 14); linea(c, 110, 615, 560, 615, C(0xF6E3C6), 14);
  // lámpara de pie con luz cálida
  linea(c, 1170, 640, 1170, 1250, C(0x2A2040), 16); glow(c, 1170, 640, 560 * calida, 0xFFC88A, 0.65 * calida);
  sh(c, smooth([[1080, 660], [1110, 560], [1230, 560], [1260, 660]], true), lin(c, 0, 560, 0, 660, [C(0xFFE3B0), C(0xF0A860)]), { w: 7 });
  // repisa con planta
  sh(c, rr(700, 560, 1000, 584, 10), C(0xC98A6E), { w: 5 }); sh(c, rr(760, 470, 840, 562, 14), C(0xFF8A7A), { w: 5 });
  for (const a of [-0.7, -0.2, 0.3, 0.8]) sh(c, smooth([[800, 480], [800 + 60 * sen(a), 400], [800 + 130 * sen(a), 360 - 30 * cos(a)]]), 'rgba(0,0,0,0)', { w: 0 }), trazo(c, smooth([[800, 480], [800 + 60 * sen(a), 400], [800 + 130 * sen(a), 360 - 30 * cos(a)]]), C(0x3FA66B), 16);
  // piso de madera
  c.fillStyle = lin(c, 0, 1250, 0, h, [C(0xC9875E), C(0x8A4F32)]); c.fillRect(0, 1250, w, h - 1250);
  for (let k = 0; k < 10; k++) linea(c, 0, 1300 + k * 95, w, 1300 + k * 95, C(0x5A2E1A, 0.25), 4);
  // balón y colchoneta de pilates (es su oficio)
  sh(c, el(1220, 1180, 150), rad(c, 1170, 1120, 220, [C(0x9CF5E4), C(0x2FB5A8)]), { w: 8, sombra: [14, 22, 0.35] }); trazo(c, curva([1080, 1150], [1220, 1080], [1360, 1150]), C(0xFFFFFF, 0.35), 8);
  sh(c, rr(40, 1080, 140, 1300, 46), lin(c, 40, 0, 140, 0, [C(0xC9B8EC), C(0x8E78CC)]), { w: 7 }); trazo(c, el(90, 1110, 40, 20), OUT, 5);
}
const sala = (c, px = 0, py = 0) => c.drawImage(fondo('sala', 700, 1100, (k) => { k.scale(0.5, 0.5); fSala(k); }), -160 + px, -140 + py, 1400, 2200);
const salaBorrosa = (c, px = 0) => c.drawImage(fondo('salaB', 700, 1100, (k) => { k.scale(0.5, 0.5); k.filter = 'blur(5px)'; fSala(k); }), -160 + px, -140, 1400, 2200);
const tapete = (c, x, y) => { sh(c, el(x, y, 520, 170), lin(c, 0, y - 170, 0, y + 170, [C(0xF6C08A), C(0xD87A6A)]), { w: 8 }); trazo(c, el(x, y, 450, 130), C(0xFFFFFF, 0.35), 6); };
function corazones(c, t, x, y, n = 8, semilla = 4, al = 0.9) { const r = azar(semilla); for (let i = 0; i < n; i++) { const d = (t * (0.35 + r() * 0.3) + r()) % 1, xx = x + (r() - 0.5) * 520 + 30 * sen(t * 2 + i), yy = y - d * 700; tr(c, xx, yy, 0.6 + r() * 0.7, 20 * sen(t + i), () => { c.fillStyle = C([0xFF6F92, 0xFFC46A, 0xFF9AB2][i % 3], al * Math.sin(Math.PI * d)); c.fill(L.unir(L.unir(el(-14, 0, 18), el(14, 0, 18)), poly([[-31, 6], [31, 6], [0, 42]]))); }); } }
function burbuja(c, x, y, s, txt, tam = 72, { cola = 'abajo', col = [0xFFFFFF, 0xF3E9FF], colTexto = 0x3A2440 } = {}) {
  if (s <= 0.01) return;
  tr(c, x, y, s, 0, () => { const w = L.mide(c, txt, tam) + tam * 1.2, h = tam * 1.7; const b = rr(-w / 2, -h / 2, w / 2, h / 2, h / 2);
    if (cola) L.unir(b, poly(cola === 'abajo' ? [[-40, h / 2 - 10], [10, h / 2 - 10], [-50, h / 2 + 60]] : [[w / 2 - 70, h / 2 - 10], [w / 2 - 20, h / 2 - 10], [w / 2 + 20, h / 2 + 60]]));
    sh(c, b, lin(c, 0, -h / 2, 0, h / 2, col.map((k) => C(k))), { w: 7, sombra: [12, 20, 0.4] }); text(c, txt, 0, tam * 0.36, tam, { col: C(colTexto) }); });
}
const flash = (c, t, t0, d = 0.16) => { const q = pr(t, t0, t0 + d); if (q > 0 && q < 1) { c.fillStyle = C(0xFFF6E8, 0.55 * (1 - q)); c.fillRect(0, 0, W, H); } };
const LAURA = 'Profe, ¿me pasas la clase de mañana de las 6 a las 7?';
// ---------- 1. por fin a jugar (gancho: "Mami, ¿jugamos?" y Lion grande desde el cuadro 0) ----------
function s1(c, t) {
  cam(c, 540, lerp(1060, 1000, eo(pr(t, 0, 2.9))), lerp(1.12, 1.04, eo(pr(t, 0, 2.9))), -0.6 + 0.8 * sen(t * 1.2), () => {
    sala(c, 10 * sen(t * 0.5)); polvo(c, t, 22, 2, 0xFFE8C0, 0.35); tapete(c, 560, 1560);
    coneja(c, 360, 1010, 1.0, t, { mira: [0.4, 0.7], parp: (t % 2.6) > 1.9 && (t % 2.6) < 2.02 ? 0.9 : 0, boca: 'sonrisa', rot: 4 * sen(t * 1.6), der: [150, 470 + 8 * sen(t * 3)], izq: [-60, 420] });
    rompecabezas(c, 600, 1600, 0.78, 5, { t });
    const sube = back(pr(t, 0.0, 0.5));
    coneja(c, 820, 1180, 0.66, t, { nina: true, mira: [-0.6, -0.3], parp: (t % 3.1) > 2.2 && (t % 3.1) < 2.32 ? 0.9 : 0, boca: 'risa', rot: -6 + 5 * sen(t * 5), izq: [-150, lerp(300, 60, sube) + 10 * sen(t * 7)], der: [130, 420] });
    fichaSuelta(c, 820 - 150 * 0.66, 1180 + lerp(300, 60, sube) * 0.66 - 70 + 7 * sen(t * 7), 0.42, 10 * sen(t * 4));
    tel(c, 1010, 1420, 0.7, 12, (w, h) => { c.fillStyle = C(0x15122A); c.fillRect(0, 0, w, h); }, { halo: 0.5 * pr(t, 2.3, 2.9) });
    corazones(c, t, 600, 1200, 7, 4, 0.7);
  });
  burbuja(c, 640, 780 + 6 * sen(t * 4), lerp(0.85, 1, back(pr(t, 0, 0.35))) * (1 + 0.04 * sen(t * 6)), 'Mami, ¿jugamos?', 86);
  lion(c, 950, 1560, 1.3, parpadea(t, 'feliz'), { rot: -8 + 3 * sen(t * 2), izq: null, der: null });
  vineta(c, 0.4);
}
// ---------- 2. suena el WhatsApp ----------
function s2(c, t) {
  const u = t - 2.85, v = 9 * sen(t * 95) * (Math.floor(u * 2.6) % 2 === 0 ? 1 : 0);
  salaBorrosa(c, -20); c.fillStyle = C(0x140A24, 0.35); c.fillRect(0, 0, W, H);
  cam(c, W / 2, H / 2, lerp(0.9, 1.06, eo(pr(u, 0, 1.9))), 0, () => {
    for (const a of [2.95, 3.35, 3.75, 4.15]) onda(c, 540, 1180, t, a, 0x7CF0B8, 3, 520);
    tel(c, 540 + v, 1180, 2.2, 8 + v * 0.3, (w, h) => {
      c.fillStyle = lin(c, 0, 0, 0, h, [C(0x2A2448), C(0x15122A)]); c.fillRect(0, 0, w, h);
      text(c, '8:31', w / 2, 120, 54, { f: 'PopS' }); text(c, 'p. m.', w / 2, 150, 20, { f: 'PopS', col: C(0xB8B2D0) });
      const q = back(pr(t, 3.0, 3.3)); if (q > 0) tr(c, w / 2, 230, q, 0, () => { sh(c, rr(-90, -40, 90, 40, 16), C(0xFFFFFF, 0.94), { w: 0 }); sh(c, el(-62, -8, 14), C(0x2FB59A), { w: 0 }); text(c, 'Laura', -40, -6, 16, { al: 'l', col: C(0x2A1A3A) }); text(c, 'Profe, ¿me pasas...', -76, 22, 13, { al: 'l', f: 'PopS', col: C(0x4A3A5A) }); });
    }, { halo: 0.6 });
    insignia(c, '1', 790, 760, 90, 0xFFC46A, 0xE0407A, spring(t - 3.1, 2.4, 8), 8);
  });
  coneja(c, 160, 1700, 0.9, t, { mira: [0.9, -0.5], boca: 'o', orejas: -18 * pr(t, 3.0, 3.3), rot: 10, cuerpo: false });
  flash(c, t, 2.85); vineta(c, 0.45);
}
// ---------- 3. el mensaje ----------
function s3(c, t) {
  const u = t - 4.8;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1B1140), C(0x43308A), C(0x8A4BA8)]); c.fillRect(0, 0, W, H); polvo(c, t, 24, 6, 0xFFFFFF, 0.3);
  cam(c, W / 2, H / 2 + 20, lerp(1.08, 1, eo(pr(u, 0, 0.6))) + 0.05 * pr(u, 0.6, 4.2), 1.2 * sen(t * 1.1), () => {
    tel(c, 540, 1180, 2.6, -3, chat(c, t, 'Laura · alumna', [[LAURA, 4.95], ['¿Porfa?', 7.2]], 15));
    coneja(c, 230, 1680, 0.8, t, { nina: true, mira: [0.7, -0.8], boca: 'plana', rot: 8, cuerpo: false, orejas: 6 });
  });
  text(c, '8:31 p. m.', 900, 720, 44, { f: 'PopS', col: C(0xFFE3B0), borde: 10 });
  flash(c, t, 4.8); vineta(c, 0.4);
}
// ---------- 4. suelta la ficha ----------
function s4(c, t) {
  const u = t - 9.05, ts = cuando('suelta'), cae = pr(t, ts, ts + 0.55), k = pr(t, 9.1, 12.7);
  cam(c, lerp(470, 520, eo(pr(u, 0, 3.6))), 1040, lerp(1.2, 1.32, eo(pr(u, 0, 3.6))), 0.8 * sen(t), () => {
    sala(c); tapete(c, 560, 1560); rompecabezas(c, 660, 1640, 0.78, 5, { t });
    coneja(c, 420, 1000, 1.05, t, { mira: [0.8, 0.8], boca: 'plana', rot: -4, orejas: 10 * k, der: [180, 330, -40], izq: [-90, lerp(380, 470, cae)] });
    tel(c, 420 + 190 * 1.05, 1000 + 300 * 1.05, 0.9, -18, chat(c, 99, 'Laura', [[LAURA, 0]], 15), { halo: 0.35 });
    fichaSuelta(c, 420 - 90 * 1.05, 1000 + lerp(380, 600, ei(cae)) * 1.05 + 40, 0.45, lerp(0, 70, cae));
    coneja(c, 860, 1250, 0.66, t, { nina: true, mira: [-0.8, -0.4], boca: t < ts + 0.6 ? 'sonrisa' : 'plana', rot: -4, izq: [-130, 330], der: [120, 360], orejas: 14 * k });
  });
  gris(c, 0.45 * k); flash(c, t, 9.05); vineta(c, 0.42 + 0.15 * k);
}
// ---------- 5. el cuaderno ----------
function s5(c, t) {
  const u = t - 12.8, tc = cuando('cupo'), tq = cuando('clases');
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x8A4F32), C(0x6A3A22)]); c.fillRect(0, 0, W, H);
  cam(c, W / 2, 1150, lerp(1.06, 1.16, eo(pr(u, 0, 2.8))), 0, () => {
    cuaderno(c, 540, 1180, 1.05, -3, t, [[12.95, 'tacha'], [tc, 'cupo'], [tq, 'clases'], [tq + 0.6, 'cuenta']]);
    for (const [a, x, y] of [[tc, 860, 860], [tq, 220, 1500], [tq + 0.4, 880, 1560]]) insignia(c, '?', x, y, 110, 0xFFC46A, 0xE0407A, spring(t - a, 2.4, 8), 10 * sen(t * 3));
    const px = 640 + 160 * sen(t * 3.1), py = 1500 + 100 * sen(t * 1.7);
    tr(c, px, py, 1, 35, () => { sh(c, rr(-14, -230, 14, 0, 8), lin(c, -14, 0, 14, 0, [C(0xFFD27A), C(0xE0A030)]), { w: 5 }); sh(c, poly([[-14, 0], [14, 0], [0, 40]]), C(0xF6E3C6), { w: 4 }); });
    P.pata(c, px - 40, py - 40, 40, { dedos: 1, rot: 40, c1: Y.PIEL_CARO[0], c2: Y.PIEL_CARO[1] });
  });
  text(c, t < 14.6 ? '8:34 p. m.' : '8:41 p. m.', 540, 1840, 44, { f: 'PopS', col: C(0xFFE3B0), borde: 10 });
  gris(c, 0.55); flash(c, t, 12.8); vineta(c, 0.5);
}
// ---------- 6. la niña se cansa ----------
function s6(c, t) {
  const u = t - 15.6, va = eio(pr(t, cuando('cansa') - 0.2, 18.4));
  cam(c, lerp(560, 600, pr(u, 0, 3.2)), 1080, lerp(1.0, 1.08, eo(pr(u, 0, 3.2))), 0, () => {
    sala(c); tapete(c, 560, 1560); rompecabezas(c, 560, 1620, 0.72, 5, { t });
    coneja(c, 300, 1000, 0.95, t, { mira: [0.8, 0.9], boca: 'plana', rot: -6, orejas: 12, der: [150, 330, -40], izq: [-60, 430] });
    tel(c, 300 + 150 * 0.95, 1000 + 300 * 0.95, 0.8, -18, chat(c, 99, 'Laura', [[LAURA, 0]], 15), { halo: 0.35 });
    coneja(c, lerp(760, 1020, va), 1210 + 18 * Math.abs(sen(t * 7)) * (va > 0 && va < 1), 0.62, t, { nina: true, mira: [-0.9, 0.3], boca: 'triste', rot: 6 * sen(t * 7) * (va < 1), orejas: 40 * va, izq: [-100, 360], der: [100, 360] });
    burbuja(c, lerp(700, 860, va), 940, back(pr(t, 15.8, 16.2)) * (1 - 0.45 * va), 'Mami...', 60, { col: [0xE8E2F0, 0xC8C0D8] });
  });
  gris(c, 0.8); flash(c, t, 15.6); vineta(c, 0.6);
}
// ---------- 7. ¿te ha pasado? rebobinado y Lion ----------
function s7(c, t) {
  const u = t - 18.8, ta = cuando('ayudante') - 0.12, col = pr(t, 19.8, 21.6);
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1C1A4A), C(0x5A3485), C(0xE89A7A)]); c.fillRect(0, 0, W, H);
  for (let k = 0; k < 40; k++) { const y = ((k * 53 + t * 900) % H); linea(c, 0, y, W, y, C(0xFFFFFF, 0.05 * (1 - col)), 6); }
  for (let k = 0; k < 3; k++) { const x = ((k * 420 - t * 1400) % 1500 + 1500) % 1500 - 200; tr(c, x, 1180, 1, 0, () => { c.fillStyle = C(0xFFFFFF, 0.12 * (1 - col)); c.fill(poly([[0, -90], [-110, 0], [0, 90]])); c.fill(poly([[110, -90], [0, 0], [110, 90]])); }); }
  cam(c, W / 2, H / 2, lerp(1.15, 1, eo(pr(u, 0, 0.6))), 1.2 * sen(t * 1.3), () => {
    lion(c, 540, lerp(1350, 820, back(pr(u, 0.05, 0.5), 1.1)), 1.55, t < 20.4 ? (Math.floor(t * 7) % 2 ? 'hablando' : 'neutral') : parpadea(t, 'feliz'), { rot: 4 * sen(t * 2.4), izq: [-150, 230 + 20 * sen(t * 3)], der: [170, 120] });
    ayudante(c, 820, 1520, 1.4 * spring(t - ta, 2.2, 7), t, { cara: Math.floor(t * 7) % 2 && t < ta + 1 ? 'hablando' : parpadea(t, 'feliz'), rot: 8 * sen(t * 4) });
  });
  gris(c, 0.8 * (1 - col)); flash(c, t, 18.8); vineta(c, 0.38);
}
// ---------- 8. el mismo momento, con el ayudante: revisa clases y cupo ----------
function chip(c, x, y, s, txt, esc, t0, t) { if (esc > 0.01) tr(c, x, y, esc * s, 0, () => { const w = L.mide(c, txt, 50) + 170, b = rr(-w / 2, -60, w / 2, 60, 60); sh(c, b, lin(c, 0, -60, 0, 60, [C(0xFFFFFF), C(0xEAF6EF)]), { w: 7, sombra: [12, 20, 0.45] }); text(c, txt, -w / 2 + 50, 18, 50, { col: C(0x2A1A3A), al: 'l' }); chulo(c, w / 2 - 62, 0, 40, spring(t - t0 - 0.25, 2.4, 8)); }); }
function s8(c, t) {
  const u = t - 22.65, tcl = cuando('clases', 1), tcu = cuando('cupo', 1);
  cam(c, 540, lerp(1120, 1060, eo(pr(u, 0, 4.3))), lerp(1.08, 1.02, eo(pr(u, 0, 4.3))), 0.6 * sen(t), () => {
    sala(c, 8 * sen(t * 0.5)); polvo(c, t, 22, 2, 0xFFE8C0, 0.35); tapete(c, 560, 1560);
    coneja(c, 360, 1010, 1.0, t, { mira: [0.4, 0.7], parp: (t % 2.6) < 0.12 ? 0.9 : 0, boca: 'risa', rot: 4 * sen(t * 1.6), der: [150, 470 + 8 * sen(t * 3)], izq: [-60, 420] });
    rompecabezas(c, 600, 1600, 0.78, lerp(5, 7, pr(t, 23.2, 26.6)), { t });
    coneja(c, 820, 1180, 0.66, t, { nina: true, mira: [-0.6, -0.1], boca: 'risa', rot: -6 + 5 * sen(t * 5), izq: [-150, 300 + 10 * sen(t * 7)], der: [130, 420] });
    const v = (t > 22.75 && t < 23.4) ? 6 * sen(t * 95) : 0;
    tel(c, 1000 + v, 1380, 0.85, 12, chat(c, t, 'Laura', [[LAURA, 22.7]], 15), { halo: 0.55 });
    ayudante(c, 1000, 1130, 0.8 * spring(t - 22.9, 2.4, 7), t, { cara: Math.floor(t * 6) % 2 ? 'hablando' : 'feliz', rot: 6 * sen(t * 3), halo: 0.7 });
    corazones(c, t, 600, 1250, 6, 7, 0.6);
  });
  chip(c, 540, 730, 0.9, 'Le quedan 3 clases', back(pr(t, tcl - 0.1, tcl + 0.25)), tcl, t);
  chip(c, 540, 870, 0.9, 'Cupo a las 7: sí', back(pr(t, tcu - 0.1, tcu + 0.25)), tcu, t);
  flash(c, t, 22.65); vineta(c, 0.35);
}
// ---------- 9. le mueve la clase y se la confirma ----------
function s9(c, t) {
  const u = t - 26.95, tm = cuando('mueve'), tc = cuando('confirma');
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1F8C8A), C(0x2FB59A), C(0xFFD08A)]); c.fillRect(0, 0, W, H); L.rayos(c, 540, 1100, t, 0xFFFFFF, 0.08); polvo(c, t, 26, 5, 0xFFFFFF, 0.4);
  cam(c, W / 2, H / 2, lerp(1.08, 1, eo(pr(u, 0, 0.6))) + 0.03 * pr(u, 0.6, 3.2), 0.8 * sen(t * 1.3), () => {
    tel(c, 330, 1160, 1.75, -5, chat(c, t, 'Laura · alumna', [[LAURA, 0], ['Listo, Laura. Tu clase queda mañana a las 7:00 a. m.', tc - 0.25, 1]], 15), { halo: 0.45 });
    agenda(c, 760, 1260, 0.82, 4, pr(t, tm, tm + 0.7), Math.max(0, 1 - Math.abs(t - tm - 0.8) * 1.6));
    chulo(c, 920, 980, 70, spring(t - tc - 0.2, 2.4, 8));
  });
  flash(c, t, 26.95); vineta(c, 0.35, 0x06323A);
}
// ---------- 10. la última ficha ----------
function s10(c, t) {
  const u = t - 30.25, tp = cuando('paró') - 0.1, q = pr(t, 30.4, tp), r = azar(11);
  cam(c, 540, 1180, lerp(1.25, 1.12, eo(pr(u, 0, 2.2))), 0, () => {
    sala(c); tapete(c, 560, 1560);
    rompecabezas(c, 560, 1500, 1.15, lerp(8, 9, eo(q)), { t, ultima: t > tp ? (t - tp) / 0.8 : null, rot: -2 });
    if (t > tp) { glow(c, 560, 1500, 600, 0xFFE9A8, 0.4 * Math.max(0, 1 - (t - tp))); for (let i = 0; i < 30; i++) { const a = r() * 6.28, v = 300 + r() * 700, d = t - tp; if (d < 1.6) tr(c, 560 + cos(a) * v * d, 1500 + sen(a) * v * d + 600 * d * d, 1, d * 400 * (r() - 0.5), () => { c.fillStyle = C([0xFF6F92, 0xFFD27A, 0x4FD6C4, 0xFFFFFF][i % 4], 1 - d / 1.6); c.fillRect(-12, -7, 24, 14); }); } }
    coneja(c, 330, 880, 0.9, t, { mira: [0.5, 0.8], boca: t > tp ? 'risa' : 'sonrisa', rot: 6, cuerpo: false });
    coneja(c, 790, 930, 0.7, t, { nina: true, mira: [-0.4, 0.8], boca: t > tp ? 'risa' : 'sonrisa', rot: -6 + (t > tp ? 6 * sen(t * 9) : 0), cuerpo: false });
  });
  flash(c, t, 30.25); vineta(c, 0.38);
}
// ---------- 11. él cuida tu agenda, tú a los tuyos (marca emocional) ----------
function s11(c, t) {
  const u = t - 32.5, tt = cuando('tuyos') - 0.1;
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x3E2C6E), C(0xC8557F), C(0xFFC88A)], [0, 0.5, 1]); c.fillRect(0, 0, W, H);
  glow(c, 540, 1150, 900, 0xFFD8A0, 0.55 + 0.1 * sen(t * 2)); L.rayos(c, 540, 1150, t, 0xFFF0D0, 0.07);
  cam(c, W / 2, H / 2, lerp(1.0, 1.08, eo(pr(u, 0, 3.6))), 0, () => {
    ayudante(c, 780, 760, 0.9 * spring(t - 32.6, 2.2, 7), t, { cara: parpadea(t, 'feliz'), halo: 0.8 });
    coneja(c, 470, 1080, 1.05, t, { mira: [0.6, 0.7], boca: 'sonrisa', rot: 8, rubor: 0.75, izq: [-10, 470], der: [250, 400], antesManos: () => coneja(c, 120, 380, 0.62, t, { nina: true, parp: t > tt ? 0.6 : 0, mira: [-0.3, -0.6], boca: 'risa', rot: -10, rubor: 0.8 }) });
    corazones(c, t, 540, 1350, 10, 9, 0.85);
  });
  const q = pr(t, 33.2, 33.8);
  if (q > 0) { c.save(); c.globalAlpha = q; text(c, 'Lion', 540, 1790, 72, { col: C(0xFFFFFF), borde: 14, colBorde: '#6A2A5A' }); text(c, 'Agenda llena sin vivir pegada al celular', 540, 1860, 34, { f: 'PopS', col: C(0xFFF3E0), borde: 8, colBorde: '#6A2A5A' }); c.restore(); }
  flash(c, t, 32.5); vineta(c, 0.3, 0x3A1030);
}
// ---------- 12. comenta GUÍA, mañana la parte 2 ----------
function s12(c, t) {
  const u = t - 36.05, tg = cuando('guía'), tm = cuando('mañana', 1);
  c.fillStyle = lin(c, 0, 0, 0, H, [C(0x1B1140), C(0x43308A), C(0xF07F9A)], [0, 0.55, 1]); c.fillRect(0, 0, W, H); polvo(c, t, 30, 3);
  cam(c, W / 2, H / 2, lerp(1.1, 1, eo(pr(u, 0, 0.6))) + 0.03 * pr(u, 0.6, 7), 1.2 * sen(t * 1.2), () => {
    // al fondo, las dos dormidas en el sofá: el capítulo 2 sigue mañana
    sh(c, rr(80, 1460, 1000, 1700, 90), lin(c, 0, 1460, 0, 1700, [C(0x8E78CC), C(0x5B4A9A)]), { w: 7 });
    coneja(c, 330, 1420, 0.55, t, { parp: 1, boca: 'sonrisa', rot: 14, cuerpo: false, orejas: 30 });
    coneja(c, 520, 1470, 0.42, t, { nina: true, parp: 1, boca: 'sonrisa', rot: -18, cuerpo: false, orejas: 30 });
    for (let k = 0; k < 3; k++) { const d = ((t * 0.6 + k / 3) % 1); text(c, 'z', 620 + d * 80, 1340 - d * 220, 40 + d * 30, { col: C(0xFFFFFF, Math.sin(Math.PI * d)) }); }
    lion(c, 600, lerp(1300, 760, back(pr(u, 0.05, 0.5), 1.1)), 1.3, t < tg + 0.8 ? (Math.floor(t * 7) % 2 ? 'hablando' : 'feliz') : parpadea(t, 'celebrando'), { rot: 4 * sen(t * 2.4), izq: [-130, 260], der: [190, 120 + 10 * sen(t * 3)] });
    tel(c, 600 + 190 * 1.3, 760 + 120 * 1.3 - 60, 1.0, 10, chat(c, t, 'Comentarios', [['GUÍA', tg + 0.1], ['GUÍA', tg + 0.5], ['¡GUÍA!', tg + 0.9]], 20), { halo: 0.5 });
  });
  insignia(c, 'GUÍA', 260, 1060, 110, 0xFFD08A, 0xF0407A, spring(t - tg, 2.4, 8), -7 + 3 * sen(t * 2));
  const p2 = back(pr(t, tm - 0.1, tm + 0.3)); if (p2 > 0) tr(c, 540, 1820, p2, 0, () => { sh(c, rr(-300, -60, 300, 60, 60), lin(c, 0, -60, 0, 60, [C(0xFFC46A), C(0xE0607A)]), { w: 7, sombra: [12, 20, 0.45] }); text(c, 'Parte 2 · mañana', 0, 18, 52); });
  flash(c, t, 36.05); vineta(c, 0.4);
}
const ESC = [[0, s1], [2.85, s2], [4.8, s3], [9.05, s4], [12.8, s5], [15.6, s6], [18.8, s7], [22.65, s8], [26.95, s9], [30.25, s10], [32.5, s11], [36.05, s12]];
function cuadro(c, t) {
  let f = ESC[0][1]; for (const [a, g] of ESC) if (t >= a) f = g;
  c.save(); f(c, t); c.restore();
  subtitulo(c, t);
}
module.exports = { ESC, cuadro };
