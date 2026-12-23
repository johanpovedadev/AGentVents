// Video "mi historia" de Lion armado con Remotion (prueba, ADR-031).
// Todo se mueve desde el frame 0: el primer cuadro ya muestra el gancho,
// a Lion entrando y el celular vibrando, para que sirva de miniatura.
import React from 'react';
import {
  AbsoluteFill, Img, Sequence, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing
} from 'remotion';
import tomasModulo from './tomas';

const { VERSIONES, framesPorToma } = tomasModulo;

export const FUENTE = 'LionSans';

// Colores vivos (Johan pidió más color, ver ADR-030).
const COLORES = {
  gancho: ['#ff3d57', '#ff9a3d'],
  chat: ['#0bb07b', '#0a7cff'],
  lion: ['#7b2ff7', '#f107a3'],
  contador: ['#00c9a7', '#005bea'],
  chats: ['#1fa2ff', '#12d8fa'],
  cta: ['#ffb000', '#ff3d57'],
  reloj: ['#ff6a00', '#ee0979'],
  playa: ['#2bc0e4', '#eaecc6'],
  lista: ['#fc466b', '#3f5efb'],
  frase: ['#8e2de2', '#4a00e0']
};
const AMARILLO = '#ffe14d';

const texto = (tam, extra = {}) => ({
  fontFamily: FUENTE, fontSize: tam, color: 'white', textAlign: 'center',
  lineHeight: 1.12, textShadow: '0 8px 0 rgba(0,0,0,0.25)', ...extra
});

const entrada = (frame, fps, retraso = 0, desde = 0) =>
  spring({ frame: frame - retraso, fps, from: desde, to: 1, config: { damping: 12, stiffness: 140 } });

// Fondo en degradé que gira y burbujas que flotan: nunca queda quieto.
const Fondo = ({ tipo, gris }) => {
  const frame = useCurrentFrame();
  const [a, b] = COLORES[tipo] || COLORES.gancho;
  const angulo = 135 + frame * 1.2;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${angulo}deg, ${a}, ${b})`, filter: gris ? 'grayscale(1)' : 'none' }}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = (i * 213 + frame * (1.5 + i * 0.4)) % 1300 - 110;
        const y = 1920 - ((i * 337 + frame * (2 + i * 0.5)) % 2200);
        const r = 60 + i * 28;
        return (
          <div key={i} style={{ position: 'absolute', left: x, top: y, width: r, height: r, borderRadius: r, background: 'rgba(255,255,255,0.13)' }} />
        );
      })}
    </AbsoluteFill>
  );
};

// Texto que entra palabra por palabra; la parte resaltada va en amarillo.
const TextoGrande = ({ contenido, resalta = '', tam = 96, top = 170, retraso = 0, desde = 0.4 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palabras = contenido.split(' ');
  const resaltadas = new Set(resalta.split(' ').filter(Boolean));
  return (
    <div style={{ position: 'absolute', top, left: 60, right: 60, ...texto(tam) }}>
      {palabras.map((p, i) => {
        const k = entrada(frame, fps, retraso + i * 2, desde);
        return (
          <span key={i} style={{ display: 'inline-block', margin: '0 16px', transform: `scale(${k}) translateY(${(1 - k) * 40}px)`, opacity: Math.min(1, k + 0.3), color: resaltadas.has(p) ? AMARILLO : 'white' }}>
            {p}
          </span>
        );
      })}
    </div>
  );
};

// Lion: entra con resorte, flota y mueve la boca (cambia de recorte).
const Lion = ({ pose = 'tel', alto = 1000, x = 540, y = 1920, habla = true, retraso = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = entrada(frame, fps, retraso, 0.55);
  const flota = Math.sin(frame / 7) * 14;
  const boca = habla && Math.floor(frame / 5) % 2 === 0 ? 'abierta' : 'cerrada';
  const ancho = alto * (339 / 623);
  return (
    <Img
      src={staticFile(`lion-${pose}-${boca}.png`)}
      style={{ position: 'absolute', height: alto, left: x - ancho / 2, top: y - alto + (1 - k) * 500 + flota, transform: `rotate(${Math.sin(frame / 11) * 3}deg)` }}
    />
  );
};

const Celular = ({ x, y, escala = 1, children }) => {
  const frame = useCurrentFrame();
  const vibra = Math.sin(frame * 2.2) * 6;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 420, height: 760, borderRadius: 60, background: '#111', border: '14px solid #222', transform: `scale(${escala}) rotate(${vibra * 0.4}deg) translateX(${vibra}px)`, boxShadow: '0 30px 60px rgba(0,0,0,0.35)', overflow: 'hidden' }}>
      {children}
    </div>
  );
};

const Gancho = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      <TextoGrande contenido={toma.texto} resalta={toma.resalta} tam={110} top={150} desde={0.85} />
      <Celular x={90} y={760} escala={0.95}>
        {[0, 1, 2, 3].map((i) => {
          const k = entrada(frame, fps, i * 9, 0.7);
          return (
            <div key={i} style={{ margin: '28px 22px 0', padding: '18px 20px', borderRadius: 24, background: '#25d366', transform: `scale(${k})`, ...texto(34, { textAlign: 'left', textShadow: 'none' }) }}>
              {['Nuevo mensaje', '3 mensajes sin leer', '¿Siguen abiertos?', '9 chats esperando'][i]}
            </div>
          );
        })}
      </Celular>
      <Lion pose="tel" alto={900} x={800} y={1920} />
    </>
  );
};

const Burbuja = ({ m, k }) => {
  const mio = m.de === 'asistente';
  return (
    <div style={{ display: 'flex', justifyContent: mio ? 'flex-end' : 'flex-start', margin: '22px 40px', transform: `scale(${k})`, transformOrigin: mio ? 'right' : 'left', opacity: Math.min(1, k * 1.5) }}>
      <div style={{ maxWidth: 760, padding: '22px 30px', borderRadius: 34, background: mio ? '#dcf8c6' : 'white', ...texto(46, { color: '#111', textAlign: 'left', textShadow: 'none' }) }}>
        {m.texto}
        <div style={{ fontSize: 26, color: '#667', textAlign: 'right', marginTop: 6 }}>{m.hora}{mio ? '  ✓✓' : ''}</div>
      </div>
    </div>
  );
};

const Chat = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      <TextoGrande contenido={toma.texto} tam={78} top={120} desde={0.5} />
      <div style={{ position: 'absolute', top: 560, left: 50, right: 50, bottom: 180, borderRadius: 50, background: '#ece5dd', overflow: 'hidden', boxShadow: '0 30px 60px rgba(0,0,0,0.3)' }}>
        <div style={{ height: 130, background: '#075e54', ...texto(48, { lineHeight: '130px', textShadow: 'none' }) }}>WhatsApp del negocio</div>
        {toma.mensajes.map((m, i) => <Burbuja key={i} m={m} k={entrada(frame, fps, 4 + i * 16, 0)} />)}
      </div>
    </>
  );
};

const LionHabla = ({ toma }) => (
  <>
    <TextoGrande contenido={toma.texto} tam={84} top={140} desde={0.5} />
    <Lion pose={toma.pose} alto={1150} x={540} y={1950} />
  </>
);

const Contador = ({ toma }) => {
  const frame = useCurrentFrame();
  const valor = Math.round(interpolate(frame, [0, 55], [0, toma.numero], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }));
  const vuelta = interpolate(frame, [0, 55], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const latido = 1 + Math.sin(frame / 4) * 0.03;
  return (
    <>
      <svg width={760} height={760} style={{ position: 'absolute', left: 160, top: 420, transform: `scale(${latido})` }}>
        <circle cx={380} cy={380} r={330} stroke="rgba(255,255,255,0.25)" strokeWidth={40} fill="none" />
        <circle cx={380} cy={380} r={330} stroke={AMARILLO} strokeWidth={40} fill="none" strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 330} strokeDashoffset={2 * Math.PI * 330 * (1 - vuelta)} transform="rotate(-90 380 380)" />
      </svg>
      <div style={{ position: 'absolute', top: 560, left: 0, right: 0, ...texto(300) }}>{valor}</div>
      <TextoGrande contenido={toma.texto} tam={74} top={1290} retraso={6} />
    </>
  );
};

const Chats = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      <TextoGrande contenido={toma.texto} tam={84} top={150} desde={0.5} />
      <div style={{ position: 'absolute', top: 520, left: 70, right: 70, display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }}>
        {Array.from({ length: toma.numero }, (_, i) => {
          const k = entrada(frame, fps, i * 3, 0);
          return (
            <div key={i} style={{ width: 270, height: 230, margin: 14, borderRadius: 34, background: 'white', transform: `scale(${k}) rotate(${(1 - k) * 25}deg)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ width: 90, height: 90, borderRadius: 90, background: '#25d366' }} />
              <div style={{ ...texto(40, { color: '#34b7f1', textShadow: 'none', marginTop: 14 }) }}>✓✓</div>
            </div>
          );
        })}
      </div>
    </>
  );
};

const Cta = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulso = 1 + Math.sin(frame / 5) * 0.06;
  const k = entrada(frame, fps, 0, 0.5);
  return (
    <>
      <div style={{ position: 'absolute', top: 230, left: 90, right: 90, padding: '50px 30px', borderRadius: 70, background: 'white', transform: `scale(${k * pulso})`, ...texto(130, { color: '#ff3d57', textShadow: 'none' }) }}>
        {toma.texto}
      </div>
      <TextoGrande contenido={toma.subtexto} tam={70} top={640} retraso={8} />
      <Lion pose="saludo" alto={1050} x={540} y={1960} />
    </>
  );
};

const Reloj = ({ toma }) => {
  const frame = useCurrentFrame();
  const minutos = frame * 9;
  return (
    <>
      <TextoGrande contenido={toma.texto} tam={96} top={170} desde={0.5} />
      <svg width={700} height={700} style={{ position: 'absolute', left: 190, top: 640 }}>
        <circle cx={350} cy={350} r={320} fill="white" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={342} y={50} width={16} height={50} rx={8} fill="#333" transform={`rotate(${i * 30} 350 350)`} />
        ))}
        <rect x={340} y={170} width={20} height={190} rx={10} fill="#222" transform={`rotate(${minutos / 12} 350 350)`} />
        <rect x={344} y={90} width={12} height={270} rx={6} fill="#ff3d57" transform={`rotate(${minutos} 350 350)`} />
        <circle cx={350} cy={350} r={22} fill="#222" />
      </svg>
    </>
  );
};

const Playa = ({ toma }) => {
  const frame = useCurrentFrame();
  const ola = Math.sin(frame / 8) * 18;
  return (
    <>
      <div style={{ position: 'absolute', left: 700, top: 380 + Math.sin(frame / 20) * 10, width: 260, height: 260, borderRadius: 260, background: '#ffd34d', boxShadow: '0 0 120px #ffd34d' }} />
      <div style={{ position: 'absolute', left: -60, right: -60, top: 1180 + ola, height: 900, background: '#1e90ff', borderRadius: '50% 50% 0 0' }} />
      <div style={{ position: 'absolute', left: -60, right: -60, top: 1500 - ola, height: 600, background: '#f4d58d', borderRadius: '50% 50% 0 0' }} />
      <TextoGrande contenido={toma.texto} tam={88} top={150} desde={0.5} />
      <Lion pose="saludo" alto={900} x={380} y={1900} habla={false} />
    </>
  );
};

const Lista = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      <TextoGrande contenido={toma.titulo} tam={120} top={260} desde={0.5} />
      {toma.items.map((item, i) => {
        const k = entrada(frame, fps, 8 + i * 14, 0);
        return (
          <div key={i} style={{ position: 'absolute', top: 760 + i * 330, left: 70, right: 70, padding: '50px 40px', borderRadius: 50, background: 'white', transform: `translateX(${(1 - k) * -1100}px) rotate(${(i % 2 ? 1 : -1) * 2}deg)`, ...texto(70, { color: '#3f2b96', textShadow: 'none' }) }}>
            {item}
          </div>
        );
      })}
    </>
  );
};

const Frase = ({ toma }) => {
  const frame = useCurrentFrame();
  const brillo = 0.5 + Math.sin(frame / 6) * 0.5;
  return (
    <div style={{ filter: `drop-shadow(0 0 ${20 + brillo * 30}px rgba(255,225,77,0.6))` }}>
      <TextoGrande contenido={toma.texto} resalta={toma.resalta} tam={128} top={560} desde={0.3} />
    </div>
  );
};

const ESCENAS = { gancho: Gancho, chat: Chat, lion: LionHabla, contador: Contador, chats: Chats, cta: Cta, reloj: Reloj, playa: Playa, lista: Lista, frase: Frase };

// Cada toma entra con un zoom corto y un destello blanco en los primeros frames.
const Toma = ({ toma, primera }) => {
  const frame = useCurrentFrame();
  const Escena = ESCENAS[toma.tipo];
  const zoom = interpolate(frame, [0, 10], [primera ? 1.04 : 1.12, 1], { extrapolateRight: 'clamp' });
  const destello = primera ? 0 : interpolate(frame, [0, 5], [0.7, 0], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
      <Fondo tipo={toma.tipo} gris={toma.gris} />
      <Escena toma={toma} />
      <AbsoluteFill style={{ background: 'white', opacity: destello }} />
    </AbsoluteFill>
  );
};

const Progreso = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return <div style={{ position: 'absolute', top: 0, left: 0, height: 14, width: `${(frame / durationInFrames) * 100}%`, background: AMARILLO }} />;
};

export const MiHistoria = ({ version }) => {
  const { fps } = useVideoConfig();
  const largo = framesPorToma(fps);
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      {VERSIONES[version].map((toma, i) => (
        <Sequence key={i} from={i * largo} durationInFrames={largo}>
          <Toma toma={toma} primera={i === 0} />
        </Sequence>
      ))}
      <Progreso />
    </AbsoluteFill>
  );
};
