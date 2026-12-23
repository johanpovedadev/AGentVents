// Muestra de las expresiones de Lion (ADR-033): un video corto donde Lion actúa, y la hoja con todas sus caras.
import React from 'react';
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { LionAnimado, tinteEnFrame } from './lion/Lion';
import estilosModulo from './estilos';
import emocionesModulo from './lion/emociones';
import { FUENTE } from './MiHistoria';

const { estilo } = estilosModulo;
const { EMOCIONES } = emocionesModulo;

// Cinco tomas de 3 s. Primero la causa (llega un chat, el texto) y después la reacción de Lion.
export const TOMAS_ACTUA = [
  { estilo: 'noche', texto: '¿Te escriben a las 11 p. m.?', chats: true,
    claves: [[0, 'cansado'], [1.5, 'sorprendido']] },
  { estilo: 'noche', texto: 'Si no contestas, el cliente se va',
    claves: [[0, 'preocupado'], [2.2, 'preocupado', { emote: 'sudor' }]] },
  { estilo: 'pizarra', texto: '¿Y si tu WhatsApp contestara solo?',
    claves: [[0, 'pensando'], [1.7, 'idea']] },
  { estilo: 'vivo', fondo: 2, texto: 'Responde y agenda por ti',
    claves: [[0, 'decidido'], [1.4, 'feliz']] },
  { estilo: 'vivo', fondo: 3, texto: 'Comenta GUÍA',
    claves: [[0, 'picaro'], [0.9, 'celebrando']] }
];

const Grano = ({ opacidad = 0.12 }) => (
  <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: opacidad }}>
    <filter id="grano"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" /></filter>
    <rect width="100%" height="100%" filter="url(#grano)" />
  </svg>
);

const Fondo = ({ nombre, indice = 0, tinte }) => {
  const frame = useCurrentFrame();
  const e = estilo(nombre);
  const [a, b] = e.fondos[indice % e.fondos.length];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${150 + frame * 0.8}deg, ${a}, ${b})` }}>
      {e.grano ? <Grano /> : null}
      {nombre === 'noche' ? [0, 1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} style={{ position: 'absolute', left: (i * 157) % 1000 + 40, top: (i * 233) % 700 + 60, width: 8, height: 8, borderRadius: 8, background: 'white', opacity: 0.3 + 0.7 * Math.abs(Math.sin(frame / 9 + i)) }} />
      )) : null}
      {tinte ? <AbsoluteFill style={{ background: tinte }} /> : null}
    </AbsoluteFill>
  );
};

const Titulo = ({ texto, color, acento }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = spring({ frame, fps, from: 0.7, to: 1, config: { damping: 11, stiffness: 150 } });
  return (
    <div style={{ position: 'absolute', top: 150, left: 70, right: 70, textAlign: 'center', fontFamily: FUENTE, fontSize: 92, lineHeight: 1.1, color, transform: `scale(${k})`, textShadow: '0 6px 0 rgba(0,0,0,0.25)' }}>
      {texto.split(' ').map((p, i) => (
        <span key={i} style={{ color: /GUÍA|solo|11/.test(p) ? acento : color }}>{p} </span>
      ))}
    </div>
  );
};

const Chats = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return [0, 1, 2].map((i) => {
    const k = spring({ frame: frame - i * 9, fps, from: 0.4, to: 1, config: { damping: 10 } });
    return (
      <div key={i} style={{ position: 'absolute', left: 90 + (i % 2) * 40, top: 560 + i * 130, padding: '22px 30px', borderRadius: 30, background: '#25d366', color: 'white', fontFamily: FUENTE, fontSize: 40, transform: `scale(${k})`, transformOrigin: 'left', boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>
        {['¿Tienen cita?', '¿Hola?', '¿Siguen abiertos?'][i]}
      </div>
    );
  });
};

const TomaActua = ({ toma }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = estilo(toma.estilo);
  const barrido = e.transicion === 'barrido' ? interpolate(frame, [0, 8], [0, 1080], { extrapolateRight: 'clamp' }) : 1080;
  const destello = e.transicion === 'destello' ? interpolate(frame, [0, 5], [0.7, 0], { extrapolateRight: 'clamp' }) : 0;
  return (
    <AbsoluteFill>
      <Fondo nombre={toma.estilo} indice={toma.fondo || 0} tinte={tinteEnFrame(toma.claves, frame, fps)} />
      <Titulo texto={toma.texto} color={e.texto} acento={e.acento} />
      {toma.chats ? <Chats /> : null}
      <LionAnimado claves={toma.claves} x={toma.chats ? 700 : 540} y={1880} alto={1150} />
      {barrido < 1080 ? <div style={{ position: 'absolute', top: 0, bottom: 0, left: barrido, right: 0, background: e.acento }} /> : null}
      <AbsoluteFill style={{ background: 'white', opacity: destello }} />
    </AbsoluteFill>
  );
};

export const LionActua = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      {TOMAS_ACTUA.map((toma, i) => (
        <Sequence key={i} from={i * 3 * fps} durationInFrames={3 * fps}>
          <TomaActua toma={toma} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// Hoja de modelo: todas las emociones en una sola imagen, con su nombre y su adorno.
export const LionHoja = () => {
  const nombres = Object.keys(EMOCIONES);
  const columnas = 6;
  return (
    <AbsoluteFill style={{ background: '#f3ead6' }}>
      <Grano opacidad={0.08} />
      <div style={{ position: 'absolute', top: 30, left: 0, right: 0, textAlign: 'center', fontFamily: FUENTE, fontSize: 52, color: '#2b2118' }}>Las emociones de Lion</div>
      {nombres.map((n, i) => {
        const cx = 160 + (i % columnas) * 320;
        const cy = 500 + Math.floor(i / columnas) * 500;
        return (
          <React.Fragment key={n}>
            <Sequence from={-20} layout="none">
              <LionAnimado claves={[[0, n]]} x={cx} y={cy} alto={420} entrada={false} />
            </Sequence>
            <div style={{ position: 'absolute', left: cx - 150, width: 300, top: cy + 10, textAlign: 'center', fontFamily: FUENTE, fontSize: 32, color: '#2b2118' }}>{n}</div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};
