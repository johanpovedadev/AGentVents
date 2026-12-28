'use strict';
/**
 * Plan del reel de Lion en 3D (Blender) a partir del guion.
 *
 * En fácil: es la "partitura" del muñeco. Le das las frases que va a decir Lion y qué gesto hace en cada una, y
 * esto calcula cuadro por cuadro cuánto abre la boca (por sílabas), cuándo parpadea, cómo mueve los brazos y la
 * cabeza, y dónde va la cámara. Blender solo lee esa partitura y la actúa; así la parte que piensa se puede probar
 * con node:test sin abrir Blender.
 *
 * En técnico: función pura guion → plan JSON (fotogramas a 24 fps). Boca: sílabas por núcleos vocálicos del
 * español, cada sílaba es una curva de apertura (seno) con amplitud según la vocal (a abre más, o/u redondean).
 * Gestos: biblioteca de poses (ángulos de hombro y codo) con transiciones; el otro brazo descansa. Parpadeos con
 * azar fijo (semilla) para que el render sea repetible. Truco para recordarlo: "guion → partitura → actor".
 */

const FPS = 24;
const RITMO = 5.8; // sílabas por segundo de una voz clara en español (la voz del PC se ajusta a cada hueco)
const PAUSA = 0.28; // segundos entre frases
const INICIO = 0.15;
const COLA = 0.9; // segundos al final para que se lea el "Sígueme"

const VOCALES = 'aeiouáéíóúü';
const FUERTES = 'aeoáéíóú';
const APERTURA = { a: 1, á: 1, e: 0.72, é: 0.78, o: 0.8, ó: 0.85, i: 0.5, í: 0.55, u: 0.45, ú: 0.5, ü: 0.45 };
const REDONDA = { o: 1, ó: 1, u: 1, ú: 1, ü: 1 };

/** Lado "a" = brazo a la izquierda de la cámara (el derecho de Lion); "b" = a la derecha de la cámara. */
const POSES = {
  reposo: { hombro: [0, 12, 0], codo: [-18, 0, 0] },
  cintura: { hombro: [0, 42, 0], codo: [0, -85, 0] },
  saludo: { hombro: [0, 100, 0], codo: [0, 70, 0], vaiven: { eje: 'codo', grados: 24, hz: 2.6 } },
  senalar: { hombro: [-20, 148, 0], codo: [0, 14, 0] },
  explicar: { hombro: [-38, 28, 0], codo: [-58, 0, 0], vaiven: { eje: 'hombro', grados: 6, hz: 1.4 } },
  pensar: { hombro: [-50, -25, 0], codo: [-120, 0, 0] },
  celebrar: { hombro: [0, 150, 0], codo: [0, 22, 0], vaiven: { eje: 'hombro', grados: 10, hz: 3.2 } },
  camara: { hombro: [-78, 26, 0], codo: [-12, 0, 0] },
};

/** Qué hace cada brazo en cada gesto del guion. */
const GESTOS = {
  reposo: { a: 'reposo', b: 'reposo' },
  saludo: { a: 'saludo', b: 'cintura' },
  senalar: { a: 'reposo', b: 'senalar' },
  explicar: { a: 'explicar', b: 'explicar' },
  pensar: { a: 'reposo', b: 'pensar' },
  celebrar: { a: 'celebrar', b: 'celebrar' },
  camara: { a: 'camara', b: 'cintura' },
};

const PLANOS = ['medio', 'cerca', 'lado'];

function limpiar(texto) {
  return String(texto || '').toLowerCase().replace(/[^a-záéíóúüñ\s]/g, ' ');
}

/**
 * Sílabas aproximadas: cada grupo de vocales es un núcleo, salvo dos vocales fuertes juntas (hiato: "le-o").
 * Devuelve la vocal que manda en cada sílaba (la que define cómo se abre la boca).
 */
function silabas(texto) {
  const res = [];
  for (const palabra of limpiar(texto).split(/\s+/).filter(Boolean)) {
    if (palabra === 'y') { res.push('i'); continue; } // la "y" sola suena como i
    let grupo = '';
    const cerrar = () => {
      if (!grupo) return;
      const fuerte = [...grupo].find((v) => FUERTES.includes(v));
      res.push(fuerte || grupo[grupo.length - 1]);
      grupo = '';
    };
    [...palabra].forEach((ch, i) => {
      if (!VOCALES.includes(ch)) { cerrar(); return; }
      const ultima = grupo[grupo.length - 1];
      // "qu" y "gu" + e/i: la u no suena (que, guiso).
      if (!grupo && ch === 'u' && 'qg'.includes(palabra[i - 1]) && 'eéií'.includes(palabra[i + 1])) return;
      if (ultima && FUERTES.includes(ultima) && FUERTES.includes(ch)) cerrar();
      grupo += ch;
    });
    cerrar();
  }
  return res;
}

function duracionFrase(texto) {
  return Math.max(0.6, silabas(texto).length / RITMO);
}

function azar(semilla) {
  let s = semilla >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function validar(guion) {
  if (!guion || !Array.isArray(guion.frases) || guion.frases.length === 0) {
    throw new Error('El guion necesita al menos una frase');
  }
  guion.frases.forEach((f, i) => {
    if (!f.texto || !String(f.texto).trim()) throw new Error(`La frase ${i + 1} no tiene texto`);
    if (f.gesto && !GESTOS[f.gesto]) throw new Error(`Gesto desconocido en la frase ${i + 1}: ${f.gesto}`);
    if (f.plano && !PLANOS.includes(f.plano)) throw new Error(`Plano desconocido en la frase ${i + 1}: ${f.plano}`);
  });
}

/** Tiempos de cada frase: el que trae el guion manda; si no, se calcula por sílabas. */
function tiempos(frases) {
  let t = INICIO;
  return frases.map((f) => {
    const inicio = typeof f.inicio === 'number' ? f.inicio : t;
    const fin = typeof f.fin === 'number' ? f.fin : inicio + duracionFrase(f.texto);
    t = fin + PAUSA;
    return { ...f, inicio: +inicio.toFixed(3), fin: +fin.toFixed(3) };
  });
}

/** Apertura de boca en cada cuadro: una "lomita" por sílaba repartida en la frase. */
function boca(frases, cuadros, fps) {
  const abre = new Array(cuadros).fill(0);
  const redondo = new Array(cuadros).fill(0);
  for (const f of frases) {
    const vs = silabas(f.texto);
    const paso = (f.fin - f.inicio) / vs.length;
    vs.forEach((v, i) => {
      const t0 = f.inicio + i * paso;
      const ini = Math.floor(t0 * fps);
      const fin = Math.ceil((t0 + paso) * fps);
      for (let c = Math.max(0, ini); c <= Math.min(cuadros - 1, fin); c++) {
        const x = (c / fps - t0) / paso;
        if (x < 0 || x > 1) continue;
        const a = (APERTURA[v] || 0.6) * Math.sin(Math.PI * x);
        if (a > abre[c]) { abre[c] = a; redondo[c] = REDONDA[v] ? 1 : 0; }
      }
    });
  }
  return abre.map((a, c) => ({ cuadro: c + 1, abre: +a.toFixed(3), redondo: redondo[c] }));
}

function parpadeos(cuadros, fps, semilla) {
  const r = azar(semilla);
  const res = [];
  let t = 0.9 + r() * 0.8;
  while (t * fps < cuadros - 6) {
    res.push(Math.round(t * fps) + 1);
    t += 2.2 + r() * 1.6;
  }
  return res;
}

function sumar(a, b) { return a.map((x, i) => x + b[i]); }

/** Ángulos de un brazo en un instante, con el vaivén de la pose (saludar, celebrar). */
function pose(nombre, seg) {
  const p = POSES[nombre];
  let hombro = [...p.hombro];
  let codo = [...p.codo];
  if (p.vaiven) {
    const d = p.vaiven.grados * Math.sin(2 * Math.PI * p.vaiven.hz * seg);
    if (p.vaiven.eje === 'codo') codo = sumar(codo, [0, d, 0]); else hombro = sumar(hombro, [0, d, 0]);
  }
  return { hombro, codo };
}

/** Claves de brazos cada 2 cuadros: la pose de la frase, entrando un poco antes de que empiece a hablar. */
function brazos(frases, cuadros, fps) {
  const ADELANTO = 0.25;
  const claves = [];
  for (let c = 1; c <= cuadros; c += 2) {
    const seg = (c - 1) / fps;
    const f = [...frases].reverse().find((x) => seg >= x.inicio - ADELANTO) || frases[0];
    const g = GESTOS[f.gesto || 'reposo'];
    // Mezcla suave con el gesto anterior durante 0,3 s.
    const idx = frases.indexOf(f);
    const prev = idx > 0 ? GESTOS[frases[idx - 1].gesto || 'reposo'] : GESTOS.reposo;
    const k = Math.min(1, Math.max(0, (seg - (f.inicio - ADELANTO)) / 0.3));
    const suave = k * k * (3 - 2 * k);
    const lado = (l) => {
      const a = pose(prev[l], seg);
      const b = pose(g[l], seg);
      const mezcla = (x, y) => x.map((v, i) => +(v + (y[i] - v) * suave).toFixed(2));
      return { hombro: mezcla(a.hombro, b.hombro), codo: mezcla(a.codo, b.codo) };
    };
    claves.push({ cuadro: c, a: lado('a'), b: lado('b') });
  }
  return claves;
}

/** Cabeza y cejas: un asentimiento al empezar cada frase y cejas arriba en las que llevan énfasis. */
function cabeza(frases, fps, semilla) {
  const r = azar(semilla + 7);
  const claves = [{ cuadro: 1, rx: 0, ry: 0, rz: 0, cejas: 0 }];
  for (const f of frases) {
    const c = Math.round(f.inicio * fps) + 1;
    const lado = r() < 0.5 ? -1 : 1;
    const enfasis = /[¡!¿?]/.test(f.texto) || f.gesto === 'celebrar' ? 1 : 0.4;
    claves.push({ cuadro: c, rx: 5, ry: 4 * lado, rz: 6 * lado, cejas: enfasis });
    claves.push({ cuadro: c + Math.round(0.35 * fps), rx: -3, ry: -2 * lado, rz: 3 * lado, cejas: enfasis * 0.5 });
    claves.push({ cuadro: Math.round(f.fin * fps) + 1, rx: 1, ry: 0, rz: lado, cejas: 0 });
  }
  return claves;
}

/** Tronco: respira siempre y da saltitos cuando celebra. */
function tronco(frases, cuadros, fps) {
  const claves = [];
  for (let c = 1; c <= cuadros; c += 3) {
    const seg = (c - 1) / fps;
    const f = frases.find((x) => seg >= x.inicio && seg <= x.fin);
    const salto = f && f.gesto === 'celebrar' ? 0.05 * Math.abs(Math.sin(2 * Math.PI * 1.6 * (seg - f.inicio))) : 0;
    claves.push({ cuadro: c, z: +(0.012 * Math.sin(seg * 3.2) + salto).toFixed(4) });
  }
  return claves;
}

function camara(frases, fps) {
  return frases.map((f) => ({ cuadro: Math.round(Math.max(0, f.inicio - 0.2) * fps) + 1, plano: f.plano || 'medio' }));
}

/**
 * Arma el plan completo.
 * @param {{titulo?: string, semilla?: number, frases: Array<{texto: string, subtitulo?: string, gesto?: string,
 *   plano?: string, tarjeta?: {titulo: string, pasos?: string[]}, inicio?: number, fin?: number}>}} guion
 */
function planDesdeGuion(guion, { fps = FPS } = {}) {
  validar(guion);
  const semilla = guion.semilla || 24;
  const frases = tiempos(guion.frases);
  const duracion = +(frases[frases.length - 1].fin + COLA).toFixed(3);
  const cuadros = Math.ceil(duracion * fps);
  return {
    version: 1,
    titulo: guion.titulo || '',
    fps,
    cuadros,
    duracion,
    frases: frases.map((f) => ({
      texto: f.texto,
      subtitulo: (f.subtitulo || f.texto).toUpperCase(),
      inicio: f.inicio,
      fin: f.fin,
      gesto: f.gesto || 'reposo',
      plano: f.plano || 'medio',
      ...(f.tarjeta ? { tarjeta: f.tarjeta } : {}),
    })),
    boca: boca(frases, cuadros, fps),
    parpadeos: parpadeos(cuadros, fps, semilla),
    brazos: brazos(frases, cuadros, fps),
    cabeza: cabeza(frases, fps, semilla),
    tronco: tronco(frases, cuadros, fps),
    camara: camara(frases, fps),
  };
}

/** Líneas para ponerle la voz en el PC (mismo formato que los otros videos de Lion). */
function lineasVoz(plan) {
  return plan.frases.map((f) => ({ inicio: f.inicio, fin: f.fin, voz: f.texto, subtitulo: [f.subtitulo] }));
}

module.exports = {
  planDesdeGuion, lineasVoz, silabas, duracionFrase, pose, bocaDeFrases: boca, parpadeos, POSES, GESTOS, PLANOS, FPS, RITMO,
};
