// Reel de Navidad "con movimiento" armado con Remotion (23 dic 2026, ADR-036).
//
// En fácil: el mismo mensaje del reel de Navidad, pero nada entra quieto. El chat se escribe solo (notificación,
// "escribiendo…", mensajes que rebotan, chulitos que se ponen azules), la cámara se acerca al celular, Lion cae con
// rebote y cambia de cara, las escenas pasan con un barrido borroso, los subtítulos se pintan palabra por palabra
// y hay música y efectos de sonido.
//
// En técnico: cada escena es un <Sequence> que empieza TRANSICION_S/2 antes de su corte para cruzarse con la
// anterior (barrido con translateX + blur). Las animaciones salen de spring() e interpolate(); los tiempos, de
// guionNavidad.js. Cámara = transform sobre el contenedor del celular. Truco: "nada entra quieto: todo llega,
// rebota y se asienta".
import React from 'react';
import {
  AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing
} from 'remotion';
import { LionAnimado } from '../lion/Lion';
import guion from './guionNavidad';

const { CHAT, ESCENAS, SUBTITULOS, TRANSICION_S, SELLO_SEG, NOTIFICACION } = guion;

export const LETRA = 'LionInter';
export const LETRA_TITULO = 'LionInterDisplay';
const DORADO = '#ffcd5a';
const VERDE_OK = '#25d366';

const useSeg = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
const resorte = (seg, fps, config = { damping: 11, stiffness: 160 }) =>
  spring({ frame: Math.round(seg * fps), fps, config });
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

// ---------- números al azar pero siempre iguales (para que cada cuadro salga igual en cada render) ----------
function azar(semilla) {
  let s = semilla;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
const r1 = azar(24);
const NIEVE = Array.from({ length: 90 }, () => ({ x: r1() * 1080, y: r1() * 1920, r: 2 + r1() * 5, v: 40 + r1() * 100, f: r1() * 6 }));
const r2 = azar(7);
const BOKEH = Array.from({ length: 22 }, () => ({ x: r2() * 1080, y: r2() * 1920, r: 30 + r2() * 90, c: ['#ffbe5a', '#ff5a5a', '#78dc96', '#ffe6aa'][Math.floor(r2() * 4)], f: r2() * 6 }));
const r3 = azar(11);
const CONFETI = Array.from({ length: 70 }, () => ({ vx: r3() * 2 - 1, vy: -0.6 - r3(), c: ['#e12d37', DORADO, VERDE_OK, '#50a0ff', '#ffffff'][Math.floor(r3() * 5)], a: r3() * 360, t: 10 + r3() * 10 }));

// ---------- fondos ----------
const Fondo = ({ de, a, seg, deriva = 0.4 }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, ${de}, ${a})` }}>
    {BOKEH.map((b, i) => (
      <div key={i} style={{
        position: 'absolute', width: b.r * 2, height: b.r * 2, borderRadius: '50%', background: b.c, filter: 'blur(22px)',
        opacity: 0.28 + 0.14 * Math.sin(seg * 2 + b.f),
        left: ((b.x + seg * deriva * b.r + Math.sin(seg * 0.5 + b.f) * 20) % 1280) - 100 - b.r,
        top: b.y + Math.cos(seg * 0.4 + b.f) * 18 - b.r
      }} />
    ))}
  </AbsoluteFill>
);

const Nieve = ({ seg, grande = false }) => (
  <AbsoluteFill style={{ pointerEvents: 'none' }}>
    {NIEVE.map((n, i) => {
      const r = grande ? n.r * 2.2 : n.r;
      const y = (n.y + seg * n.v * (grande ? 1.6 : 1)) % 1920;
      const x = (n.x + Math.sin(seg * 1.2 + n.f) * 25 + 1080) % 1080;
      return <div key={i} style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', background: 'white', opacity: grande ? 0.35 : 0.6, filter: grande ? 'blur(3px)' : 'none' }} />;
    })}
  </AbsoluteFill>
);

const Luces = ({ seg, top = 40 }) => {
  const colores = ['#e12d37', VERDE_OK, DORADO, '#50a0ff'];
  return Array.from({ length: 16 }, (_, i) => {
    const x = 20 + i * 70;
    const y = top + 26 * Math.sin((x / 1080) * Math.PI) + 6 * Math.sin(seg * 2 + x / 90);
    const c = colores[(i + Math.floor(seg * 4)) % 4];
    return <div key={i} style={{ position: 'absolute', left: x - 9, top: y, width: 18, height: 24, borderRadius: '50%', background: c, boxShadow: `0 0 ${18 + 10 * Math.sin(seg * 6 + i)}px ${c}` }} />;
  });
};

// ---------- textos ----------
const Titular = ({ texto, edad, top = 60, tam = 72, acento = DORADO, caja = 'rgba(120,18,30,0.9)' }) => {
  const { fps } = useVideoConfig();
  const palabras = texto.split(' ');
  const fondo = interpolate(edad, [0, 0.25], [0, 1], clamp);
  return (
    <div style={{ position: 'absolute', top, left: 50, right: 50, textAlign: 'center' }}>
      <span style={{ display: 'inline', background: caja, opacity: fondo, borderRadius: 22, padding: '4px 24px', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', lineHeight: 1.35, fontFamily: LETRA_TITULO, fontSize: tam }}>
        {palabras.map((p, i) => {
          const k = resorte(edad - 0.07 * i, fps, { damping: 9, stiffness: 220 });
          const ultima = i >= palabras.length - 2;
          return (
            <span key={i} style={{ display: 'inline-block', color: ultima ? acento : 'white', opacity: Math.min(1, k * 1.5), transform: `translateY(${(1 - k) * 40}px) scale(${0.6 + 0.4 * k})`, marginRight: '0.25em' }}>{p}</span>
          );
        })}
      </span>
    </div>
  );
};

const Subtitulos = () => {
  const seg = useSeg();
  const actual = SUBTITULOS.find(([a, b]) => seg >= a && seg <= b + 0.2);
  if (!actual) return null;
  const [a, b, texto] = actual;
  const entra = interpolate(seg, [a, a + 0.2, b, b + 0.2], [0, 1, 1, 0], clamp);
  const dichas = guion.palabrasDichas(actual, seg);
  return (
    <div style={{ position: 'absolute', bottom: 210, left: 70, right: 70, textAlign: 'center', opacity: entra }}>
      <span style={{ background: 'rgba(0,0,0,0.68)', borderRadius: 24, padding: '10px 26px', lineHeight: 1.45, fontFamily: LETRA, fontWeight: 700, fontSize: 48, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>
        {texto.split(' ').map((p, i) => <span key={i} style={{ color: i < dichas ? DORADO : '#ebebf0' }}>{p} </span>)}
      </span>
    </div>
  );
};

// ---------- celular con el chat ----------
const Chulitos = ({ estado }) => {
  if (!estado) return null;
  const color = estado === 3 ? '#53bdeb' : '#aabeb9';
  const uno = (dx) => <polyline key={dx} points={`${dx},9 ${dx + 6},15 ${dx + 18},1`} fill="none" stroke={color} strokeWidth={4} />;
  return <svg width={34} height={18} style={{ marginLeft: 8 }}>{estado === 1 ? uno(2) : [uno(2), uno(13)]}</svg>;
};

const Burbuja = ({ m, seg }) => {
  const { fps } = useVideoConfig();
  const k = resorte(seg - m.seg, fps, { damping: 10, stiffness: 200 });
  return (
    <div style={{ display: 'flex', justifyContent: m.mio ? 'flex-end' : 'flex-start', marginBottom: 22 }}>
      <div style={{
        maxWidth: 620, background: m.mio ? '#005c4b' : '#202c33', color: '#e9edef', borderRadius: 26,
        borderTopRightRadius: m.mio ? 6 : 26, borderTopLeftRadius: m.mio ? 26 : 6, padding: '16px 24px 10px',
        fontFamily: LETRA, fontSize: 38, lineHeight: 1.3, opacity: Math.min(1, k * 3),
        transform: `translateY(${(1 - k) * 30}px) scale(${0.4 + 0.6 * k})`, transformOrigin: m.mio ? 'bottom right' : 'bottom left',
        boxShadow: '0 4px 10px rgba(0,0,0,0.25)'
      }}>
        {m.texto}
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', fontSize: 24, color: m.mio ? '#aabeb9' : '#8c9ba5', marginTop: 4 }}>
          {m.hora}<Chulitos estado={m.mio ? guion.estadoTick(m, seg) : 0} />
        </div>
      </div>
    </div>
  );
};

const Escribiendo = ({ seg, desde }) => {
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

const Pantalla = ({ seg }) => {
  const { fps } = useVideoConfig();
  const escribiendo = guion.escribiendoEn(seg);
  const tramo = guion.ESCRIBIENDO.find(([a, b]) => seg >= a && seg < b);
  const notif = interpolate(seg, [-0.2, 0.05, 0.8, 1.1], [0, 1, 1, 0], clamp);
  const sello = resorte(seg - SELLO_SEG, fps, { damping: 8, stiffness: 240 });
  return (
    <div style={{ position: 'absolute', inset: 26, borderRadius: 70, overflow: 'hidden', background: '#0b141a', backgroundImage: 'radial-gradient(#14202a 4px, transparent 4px)', backgroundSize: '90px 90px' }}>
      <div style={{ height: 190, background: '#1f2c34', color: 'white', fontFamily: LETRA, position: 'relative' }}>
        <div style={{ position: 'absolute', left: 40, top: 22, fontSize: 30, fontWeight: 600 }}>9:41</div>
        <div style={{ position: 'absolute', right: 50, top: 22, fontSize: 26, fontWeight: 600 }}>5G 87%</div>
        <div style={{ position: 'absolute', left: 70, top: 88, width: 80, height: 80, borderRadius: 40, background: '#e9783c', fontFamily: LETRA_TITULO, fontSize: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>L</div>
        <div style={{ position: 'absolute', left: 170, top: 92, fontSize: 38, fontWeight: 600 }}>Estudio Lion</div>
        <div style={{ position: 'absolute', left: 170, top: 140, fontSize: 28, color: escribiendo ? VERDE_OK : '#aab9be' }}>{escribiendo ? 'escribiendo…' : 'en línea'}</div>
      </div>
      <div style={{ padding: '30px 22px' }}>
        <div style={{ textAlign: 'center', marginBottom: 30 }}>
          <span style={{ background: '#182229', color: '#96a5aa', borderRadius: 12, padding: '6px 24px', fontFamily: LETRA, fontWeight: 600, fontSize: 26 }}>HOY</span>
        </div>
        {guion.mensajesVisibles(seg).map((m, i) => <Burbuja key={i} m={m} seg={seg} />)}
        {tramo ? <Escribiendo seg={seg} desde={tramo[0]} /> : null}
        {seg >= SELLO_SEG ? (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 40 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 22, background: VERDE_OK, borderRadius: 60, padding: '20px 40px 20px 22px', transform: `scale(${0.3 + 0.7 * sello}) rotate(${(1 - sello) * 12}deg)`, opacity: Math.min(1, sello * 2), boxShadow: '0 12px 30px rgba(37,211,102,0.45)' }}>
              <svg width={80} height={80}><circle cx={40} cy={40} r={40} fill="white" /><polyline points="20,40 36,57 64,22" fill="none" stroke={VERDE_OK} strokeWidth={10} strokeLinecap="round" /></svg>
              <span style={{ fontFamily: LETRA_TITULO, fontSize: 50, color: 'white' }}>Cita agendada</span>
            </div>
          </div>
        ) : null}
      </div>
      <div style={{ position: 'absolute', left: 20, right: 20, top: -160 + 190 * notif, height: 150, borderRadius: 34, background: '#f5f5f8', display: 'flex', alignItems: 'center', gap: 24, padding: '0 26px', boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
        <div style={{ width: 80, height: 80, borderRadius: 40, background: '#e9783c', color: 'white', fontFamily: LETRA_TITULO, fontSize: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>L</div>
        <div style={{ fontFamily: LETRA }}>
          <div style={{ fontSize: 28, fontWeight: 600, color: '#50505a' }}>Estudio Lion · ahora</div>
          <div style={{ fontSize: 34, color: '#141419' }}>{NOTIFICACION.texto}</div>
        </div>
      </div>
    </div>
  );
};

const EscenaChat = ({ seg }) => {
  const k = interpolate(seg, [0, 5.4], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  let escala = interpolate(k, [0, 1], [0.93, 1.05]);
  if (seg > SELLO_SEG) escala += 0.05 * Math.exp(-5 * (seg - SELLO_SEG)) * Math.sin((seg - SELLO_SEG) * 30);
  const giro = interpolate(seg, [0, 1.2], [-5, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const centroY = interpolate(k, [0, 1], [1090, 1010]);
  // El primer titular arranca ya medio armado (0,6 s), para que el cuadro 0 sirva de miniatura.
  const t0 = guion.titularEn(ESCENAS[0], seg);
  const titular = t0.texto === ESCENAS[0].titulares[0][1] ? { ...t0, edad: t0.edad + 0.6 } : t0;
  return (
    <AbsoluteFill>
      <Fondo de="#080e22" a="#1a1e46" seg={seg} />
      <Nieve seg={seg} />
      <div style={{ position: 'absolute', width: 912, height: 1612, left: 540 - 456, top: centroY - 806, borderRadius: 96, background: '#121216', border: '4px solid #464650', transform: `scale(${escala}) rotate(${giro}deg)`, boxShadow: '0 40px 80px rgba(0,0,0,0.6)' }}>
        <Pantalla seg={seg} />
        <div style={{ position: 'absolute', left: 456 - 90, top: 40, width: 180, height: 44, borderRadius: 22, background: 'black' }} />
      </div>
      <Titular texto={titular.texto} edad={titular.edad} />
      <Nieve seg={seg + 3} grande />
    </AbsoluteFill>
  );
};

const Confeti = ({ edad, cx, cy }) => {
  if (edad <= 0 || edad > 2.2) return null;
  return CONFETI.map((p, i) => {
    const x = cx + p.vx * 900 * edad;
    const y = cy + p.vy * 1100 * edad + 1300 * edad * edad;
    return <div key={i} style={{ position: 'absolute', left: x, top: y, width: p.t * 1.6, height: p.t * 0.8, background: p.c, opacity: Math.max(0, Math.min(1, 1.6 - edad / 1.4)), transform: `rotate(${p.a + edad * 400}deg)` }} />;
  });
};

const Mesa = ({ seg }) => (
  <>
    <div style={{ position: 'absolute', left: -40, right: -40, top: 1500, height: 460, borderRadius: 40, background: '#783c1e', borderTop: '30px solid #965028' }} />
    {[180, 540, 900].map((x, i) => {
      const vela = 0.8 + 0.2 * Math.sin(seg * 14 + i);
      return (
        <React.Fragment key={i}>
          <div style={{ position: 'absolute', left: x - 120, top: 1545, width: 240, height: 70, borderRadius: '50%', background: '#f0f0eb', boxShadow: 'inset 0 0 0 20px #dcdcd7' }} />
          <div style={{ position: 'absolute', left: x + 142, top: 1430, width: 16, height: 70, background: '#faf5dc' }} />
          <div style={{ position: 'absolute', left: x + 150 - 9 * vela, top: 1400 - 10 * vela, width: 18 * vela, height: 30 + 10 * vela, borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%', background: '#ffc850', boxShadow: '0 0 30px #ffb040' }} />
        </React.Fragment>
      );
    })}
  </>
);

const EscenaFamilia = ({ seg, escena }) => {
  const titular = guion.titularEn(escena, seg);
  return (
    <AbsoluteFill>
      <Fondo de="#5a0e1a" a="#28060e" seg={seg + 6} deriva={-1} />
      <Luces seg={seg} top={60} />
      <Mesa seg={seg} />
      <LionAnimado claves={escena.lion} x={540} y={1530} alto={1050} />
      <Confeti edad={seg - 2.2} cx={540} cy={900} />
      <Titular texto={titular.texto} edad={titular.edad} top={150} tam={84} caja="rgba(20,60,36,0.92)" />
      <Nieve seg={seg + 6} grande />
    </AbsoluteFill>
  );
};

const Tarjeta = ({ t, edad, color }) => {
  const { fps } = useVideoConfig();
  const k = resorte(edad, fps, { damping: 10, stiffness: 150 });
  const trazo = interpolate(edad - 0.35, [0, 0.4], [0, 1], clamp);
  return (
    <div style={{ position: 'relative', width: 920, height: 230, margin: '0 auto 70px', borderRadius: 36, background: 'white', transform: `translateY(${(1 - k) * 120}px) scaleX(${Math.max(0.02, Math.min(1, k))})`, opacity: k > 0 ? 1 : 0, boxShadow: '0 20px 50px rgba(0,0,0,0.35)', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 22, background: color }} />
      <div style={{ position: 'absolute', left: 60, top: 34, fontFamily: LETRA_TITULO, fontSize: 50, color: '#191e32' }}>{t.titulo}</div>
      <div style={{ position: 'absolute', left: 60, top: 108, width: 680, fontFamily: LETRA, fontSize: 34, color: '#464a5a' }}>{t.texto}</div>
      <svg width={116} height={116} style={{ position: 'absolute', right: 50, top: 57, opacity: trazo > 0 ? 1 : 0 }}>
        <circle cx={58} cy={58} r={58} fill={color} />
        <polyline points="30,60 52,82 88,36" fill="none" stroke="white" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={110} strokeDashoffset={110 * (1 - trazo)} />
      </svg>
    </div>
  );
};

const EscenaRecordatorio = ({ seg, escena }) => {
  const titular = guion.titularEn(escena, seg);
  return (
    <AbsoluteFill>
      <Fondo de="#06282a" a="#0a1628" seg={seg + 12} deriva={0.6} />
      <Titular texto={titular.texto} edad={titular.edad} top={130} tam={80} acento="#78f0aa" />
      <div style={{ position: 'absolute', top: 620, left: 0, right: 0 }}>
        {escena.tarjetas.map((t, i) => <Tarjeta key={i} t={t} edad={seg - 0.35 - i * 0.55} color={t.color} />)}
      </div>
      <LionAnimado claves={escena.lion} x={840} y={1600} alto={560} />
      <Nieve seg={seg + 12} grande />
    </AbsoluteFill>
  );
};

const EscenaGuia = ({ seg, escena }) => {
  const { fps } = useVideoConfig();
  const titular = guion.titularEn(escena, seg);
  const k = resorte(seg - 0.6, fps, { damping: 9, stiffness: 180 });
  const pulso = 1 + 0.04 * Math.sin((seg - 0.6) * 7);
  const brillo = (((seg - 0.6) % 1.8) / 1.8) * 1100 - 200;
  const debajo = interpolate(seg, [1, 1.4], [0, 1], clamp);
  return (
    <AbsoluteFill>
      <Fondo de="#5a0e1a" a="#28060e" seg={seg + 18} deriva={1} />
      <Luces seg={seg + 3} top={50} />
      <Titular texto={titular.texto} edad={titular.edad} top={150} tam={82} acento="white" caja="rgba(20,60,36,0.92)" />
      <LionAnimado claves={escena.lion} x={540} y={1230} alto={760} />
      <div style={{ position: 'absolute', left: 190, top: 1275, width: 700, height: 170, borderRadius: 85, background: DORADO, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: LETRA_TITULO, fontSize: 74, color: '#3c0f14', transform: `scale(${(0.5 + 0.5 * k) * pulso})`, opacity: seg > 0.6 ? Math.min(1, k * 2) : 0, boxShadow: '0 16px 40px rgba(255,205,90,0.45)' }}>
        {escena.boton}
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: brillo, width: 70, background: 'rgba(255,255,255,0.45)', transform: 'skewX(-20deg)' }} />
      </div>
      <div style={{ position: 'absolute', top: 1480, left: 0, right: 0, textAlign: 'center', fontFamily: LETRA, fontWeight: 600, fontSize: 44, color: '#ffebe1', opacity: debajo }}>{escena.debajo}</div>
      <Confeti edad={seg - 1.2} cx={540} cy={700} />
      <Nieve seg={seg + 18} grande />
    </AbsoluteFill>
  );
};

const DIBUJO = { chat: EscenaChat, familia: EscenaFamilia, recordatorio: EscenaRecordatorio, guia: EscenaGuia };

// Una escena con su barrido de entrada y de salida. El Sequence empieza medio barrido antes del corte.
const ConBarrido = ({ escena, primera, ultima }) => {
  const segLocal = useSeg() - (primera ? 0 : TRANSICION_S / 2);   // segundo dentro de la escena
  const largo = escena.hasta - escena.desde;
  const entra = primera ? 1 : interpolate(segLocal, [-TRANSICION_S / 2, TRANSICION_S / 2], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const sale = ultima ? 0 : interpolate(segLocal, [largo - TRANSICION_S / 2, largo + TRANSICION_S / 2], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const x = (1 - entra) * 1080 - sale * 1080;
  const borroso = 18 * (Math.sin(Math.PI * (1 - entra)) + Math.sin(Math.PI * sale));
  const Dibujo = DIBUJO[escena.id];
  return (
    <AbsoluteFill style={{ transform: `translateX(${x}px)`, filter: borroso > 0.5 ? `blur(${borroso}px)` : 'none' }}>
      <Dibujo seg={Math.max(0, Math.min(largo, segLocal))} escena={escena} />
    </AbsoluteFill>
  );
};

export const NavidadMovimiento = ({ conSonido = true }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      {ESCENAS.map((e, i) => {
        const primera = i === 0;
        const ultima = i === ESCENAS.length - 1;
        const desde = primera ? 0 : e.desde - TRANSICION_S / 2;
        const hasta = ultima ? e.hasta : e.hasta + TRANSICION_S / 2;
        return (
          <Sequence key={e.id} from={Math.round(desde * fps)} durationInFrames={Math.round((hasta - desde) * fps)}>
            <ConBarrido escena={e} primera={primera} ultima={ultima} />
          </Sequence>
        );
      })}
      <Subtitulos />
      {conSonido ? <Audio src={staticFile('navidad/sonido-navidad.wav')} /> : null}
    </AbsoluteFill>
  );
};
