// Piezas que comparten los reels con movimiento de Lion (ADR-036, ADR-037).
//
// En fácil: son las "fichas de Lego" de los videos: el fondo con luces borrosas, el titular que entra palabra por
// palabra, los subtítulos tipo karaoke, el celular, el dedo que toca la pantalla con su onda, el interruptor que se
// prende y el texto que se escribe solo. Cada video nuevo arma sus escenas con estas fichas, así todos se ven de la
// misma familia y ninguno queda quieto.
//
// En técnico: componentes de React sin estado que leen el tiempo con useCurrentFrame(); animaciones con spring() e
// interpolate(). Números al azar con semilla fija (mismo cuadro = misma imagen en cada render).
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import tiempo from './tiempo';

export const LETRA = 'LionInter';
export const LETRA_TITULO = 'LionInterDisplay';
export const DORADO = '#ffcd5a';
export const VERDE_OK = '#25d366';
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

export const useSeg = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

export const resorte = (seg, fps, config = { damping: 11, stiffness: 160 }) =>
  spring({ frame: Math.round(seg * fps), fps, config });

export function azar(semilla) {
  let s = semilla;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

const rb = azar(7);
const BOKEH = Array.from({ length: 22 }, () => ({ x: rb() * 1080, y: rb() * 1920, r: 30 + rb() * 90, c: ['#ffbe5a', '#ff5a5a', '#78dc96', '#ffe6aa'][Math.floor(rb() * 4)], f: rb() * 6 }));

/** Degradado con luces borrosas que flotan: el fondo nunca queda quieto. */
export const Fondo = ({ de, a, seg, deriva = 0.4, colores }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, ${de}, ${a})` }}>
    {BOKEH.map((b, i) => (
      <div key={i} style={{
        position: 'absolute', width: b.r * 2, height: b.r * 2, borderRadius: '50%', background: colores ? colores[i % colores.length] : b.c, filter: 'blur(22px)',
        opacity: 0.28 + 0.14 * Math.sin(seg * 2 + b.f),
        left: ((b.x + seg * deriva * b.r + Math.sin(seg * 0.5 + b.f) * 20) % 1280 + 1280) % 1280 - 100 - b.r,
        top: b.y + Math.cos(seg * 0.4 + b.f) * 18 - b.r
      }} />
    ))}
  </AbsoluteFill>
);

/** Titular en caja que entra palabra por palabra; las dos últimas palabras van en el color de acento. */
export const Titular = ({ texto, edad, top = 60, tam = 72, acento = DORADO, caja = 'rgba(120,18,30,0.9)', resaltar = 2 }) => {
  const { fps } = useVideoConfig();
  const palabras = texto.split(' ');
  const fondo = interpolate(edad, [0, 0.25], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', top, left: 50, right: 50, textAlign: 'center' }}>
      <span style={{ display: 'inline', background: caja, opacity: fondo, borderRadius: 22, padding: '4px 24px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', lineHeight: 1.35, fontFamily: LETRA_TITULO, fontSize: tam }}>
        {palabras.map((p, i) => {
          const k = resorte(edad - 0.07 * i, fps, { damping: 9, stiffness: 220 });
          return (
            <span key={i} style={{ display: 'inline-block', color: i >= palabras.length - resaltar ? acento : 'white', opacity: Math.min(1, k * 1.5), transform: `translateY(${(1 - k) * 40}px) scale(${0.6 + 0.4 * k})`, marginRight: '0.25em' }}>{p}</span>
          );
        })}
      </span>
    </div>
  );
};

/** Subtítulos tipo karaoke: cada palabra se pinta de dorado cuando "se dice". lista: [[desde, hasta, texto]]. */
export const Subtitulos = ({ lista, abajo = 210 }) => {
  const seg = useSeg();
  const actual = lista.find(([a, b]) => seg >= a && seg <= b + 0.2);
  if (!actual) return null;
  const [a, b, texto] = actual;
  const entra = interpolate(seg, [a, a + 0.2, b, b + 0.2], [0, 1, 1, 0], clamp);
  const dichas = tiempo.palabrasDichas(actual, seg);
  return (
    <div style={{ position: 'absolute', bottom: abajo, left: 70, right: 70, textAlign: 'center', opacity: entra }}>
      <span style={{ background: 'rgba(0,0,0,0.68)', borderRadius: 24, padding: '10px 26px', lineHeight: 1.45, fontFamily: LETRA, fontWeight: 700, fontSize: 48, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
        {texto.split(' ').map((p, i) => <span key={i} style={{ color: i < dichas ? DORADO : '#ebebf0' }}>{p} </span>)}
      </span>
    </div>
  );
};

/** Chulitos de un mensaje: 1 enviado, 2 entregado, 3 leído (azules). */
export const Chulitos = ({ estado }) => {
  if (!estado) return null;
  const color = estado === 3 ? '#53bdeb' : '#aabeb9';
  const uno = (dx) => <polyline key={dx} points={`${dx},9 ${dx + 6},15 ${dx + 18},1`} fill="none" stroke={color} strokeWidth={4} />;
  return <svg width={34} height={18} style={{ marginLeft: 8 }}>{estado === 1 ? uno(2) : [uno(2), uno(13)]}</svg>;
};

/** Burbuja de chat que entra con rebote. */
export const Burbuja = ({ texto, mio, hora, edad, ticks = 0 }) => {
  const { fps } = useVideoConfig();
  if (edad < 0) return null;
  const k = resorte(edad, fps, { damping: 10, stiffness: 200 });
  return (
    <div style={{ display: 'flex', justifyContent: mio ? 'flex-end' : 'flex-start', marginBottom: 22 }}>
      <div style={{
        maxWidth: 620, background: mio ? '#005c4b' : '#202c33', color: '#e9edef', borderRadius: 26,
        borderTopRightRadius: mio ? 6 : 26, borderTopLeftRadius: mio ? 26 : 6, padding: '16px 24px 10px',
        fontFamily: LETRA, fontSize: 38, lineHeight: 1.3, opacity: Math.min(1, k * 3), whiteSpace: 'pre-line',
        transform: `translateY(${(1 - k) * 30}px) scale(${0.4 + 0.6 * k})`, transformOrigin: mio ? 'bottom right' : 'bottom left',
        boxShadow: '0 4px 10px rgba(0,0,0,0.25)'
      }}>
        {texto}
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', fontSize: 24, color: mio ? '#aabeb9' : '#8c9ba5', marginTop: 4 }}>
          {hora}<Chulitos estado={mio ? ticks : 0} />
        </div>
      </div>
    </div>
  );
};

/** Burbuja de "escribiendo…" con tres puntos que saltan. */
export const Escribiendo = ({ seg, desde }) => {
  const { fps } = useVideoConfig();
  const k = resorte(seg - desde, fps, { damping: 12, stiffness: 220 });
  return (
    <div style={{ width: 140, height: 76, borderRadius: 26, background: '#202c33', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, transform: `scale(${0.5 + 0.5 * k})`, transformOrigin: 'left center', opacity: Math.min(1, k * 2) }}>
      {[0, 1, 2].map((i) => {
        const b = Math.max(0, Math.sin(seg * 9 - i * 0.9));
        return <div key={i} style={{ width: 18, height: 18, borderRadius: 9, background: `rgb(${150 + 80 * b},${150 + 80 * b},${150 + 80 * b})`, transform: `translateY(${-b * 12}px)` }} />;
      })}
    </div>
  );
};

/**
 * Celular con su pantalla (children va adentro). La cámara se maneja con escala, giro y centro: así el video se
 * acerca y sigue lo importante. Medidas del celular: 912 x 1612 px; la pantalla queda en 860 x 1560.
 */
export const Telefono = ({ children, escala = 1, giro = 0, centroY = 1010, hora = '9:41', fondo = '#0b141a' }) => (
  <div style={{ position: 'absolute', width: 912, height: 1612, left: 540 - 456, top: centroY - 806, borderRadius: 96, background: '#121216', border: '4px solid #464650', transform: `scale(${escala}) rotate(${giro}deg)`, boxShadow: '0 40px 80px rgba(0,0,0,0.6)' }}>
    <div style={{ position: 'absolute', inset: 26, borderRadius: 70, overflow: 'hidden', background: fondo, backgroundImage: fondo === '#0b141a' ? 'radial-gradient(#14202a 4px, transparent 4px)' : 'none', backgroundSize: '90px 90px' }}>
      <div style={{ position: 'absolute', left: 40, top: 22, fontSize: 30, fontWeight: 600, color: 'white', fontFamily: LETRA, zIndex: 2 }}>{hora}</div>
      <div style={{ position: 'absolute', right: 50, top: 22, fontSize: 26, fontWeight: 600, color: 'white', fontFamily: LETRA, zIndex: 2 }}>5G 87%</div>
      {children}
    </div>
    <div style={{ position: 'absolute', left: 456 - 90, top: 40, width: 180, height: 44, borderRadius: 22, background: 'black' }} />
  </div>
);

/** Encabezado de la app dentro del celular (barra con título y flecha atrás). */
export const BarraApp = ({ titulo, sub, colorSub = '#aab9be', avatar }) => (
  <div style={{ height: 190, background: '#1f2c34', color: 'white', fontFamily: LETRA, position: 'relative' }}>
    <div style={{ position: 'absolute', left: 26, top: 96, fontSize: 52, lineHeight: 1 }}>‹</div>
    {avatar ? <div style={{ position: 'absolute', left: 70, top: 88, width: 80, height: 80, borderRadius: 40, background: '#e9783c', fontFamily: LETRA_TITULO, fontSize: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{avatar}</div> : null}
    <div style={{ position: 'absolute', left: avatar ? 170 : 80, top: sub ? 92 : 108, fontSize: 38, fontWeight: 600 }}>{titulo}</div>
    {sub ? <div style={{ position: 'absolute', left: avatar ? 170 : 80, top: 140, fontSize: 28, color: colorSub }}>{sub}</div> : null}
  </div>
);

/** Interruptor que se prende con rebote en el segundo `prende`. */
export const Interruptor = ({ seg, prende }) => {
  const { fps } = useVideoConfig();
  const k = Math.min(1, Math.max(0, resorte(seg - prende, fps, { damping: 12, stiffness: 260 })));
  return (
    <div style={{ width: 110, height: 60, borderRadius: 30, background: k > 0.5 ? '#00a884' : '#3b4a54', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 6, left: 6 + 50 * k, width: 48, height: 48, borderRadius: 24, background: 'white', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }} />
    </div>
  );
};

/** Dedo que llega, toca en (x, y) en el segundo `toca` y deja una onda. Coordenadas dentro de la pantalla. */
export const Dedo = ({ seg, toca, x, y }) => {
  const llega = interpolate(seg, [toca - 0.45, toca - 0.05], [0, 1], { ...clamp });
  const sale = interpolate(seg, [toca + 0.25, toca + 0.6], [0, 1], clamp);
  if (llega <= 0 || sale >= 1) return null;
  const onda = interpolate(seg, [toca, toca + 0.5], [0, 1], clamp);
  const aprieta = seg >= toca - 0.05 && seg < toca + 0.12 ? 0.88 : 1;
  return (
    <>
      {seg >= toca ? <div style={{ position: 'absolute', left: x - 30 - 70 * onda, top: y - 30 - 70 * onda, width: 60 + 140 * onda, height: 60 + 140 * onda, borderRadius: '50%', border: `6px solid rgba(255,255,255,${0.8 * (1 - onda)})`, zIndex: 5 }} /> : null}
      <div style={{ position: 'absolute', left: x - 36 + (1 - llega) * 220 + sale * 220, top: y - 20 + (1 - llega) * 260 + sale * 260, width: 72, height: 96, borderRadius: '36px 36px 30px 30px', background: '#f2c49b', border: '4px solid #8a5a3c', boxShadow: '0 10px 20px rgba(0,0,0,0.35)', transform: `scale(${aprieta}) rotate(-18deg)`, opacity: 1 - sale, zIndex: 6 }}>
        <div style={{ position: 'absolute', left: 14, top: 8, width: 40, height: 30, borderRadius: 14, background: '#fde3cc' }} />
      </div>
    </>
  );
};
