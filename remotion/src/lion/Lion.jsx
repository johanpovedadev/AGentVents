// Lion animado por capas (cuerpo + cabeza + adorno) con sus emociones (ADR-033).
import React from 'react';
import { Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import emocionesModulo from './emociones';

const { emocionEnFrame, rebote } = emocionesModulo;

// Medidas del lienzo de las capas (tools/dibujarLionExpresiones.py).
const LW = 600;
const LH = 860;
const PIES_Y = 830;
const CUELLO_Y = 440;

const Emote = ({ tipo, k, frame }) => {
  if (!tipo || k <= 0) return null;
  const s = Math.max(0, k);
  const g = (x, y, hijos) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>{hijos}</g>
  );
  switch (tipo) {
    case '!':
      return g(450, 170, (
        <g transform={`rotate(${Math.sin(frame / 3) * 8})`}>
          <rect x={-11} y={-70} width={22} height={58} rx={10} fill="#ff3d57" stroke="#40200e" strokeWidth={5} />
          <circle cx={0} cy={8} r={12} fill="#ff3d57" stroke="#40200e" strokeWidth={5} />
        </g>
      ));
    case 'sudor':
      return g(0, 0, [0, 1].map((i) => {
        const ciclo = ((frame + i * 14) % 28) / 28;
        return (
          <path key={i} transform={`translate(${410 + i * 22} ${250 + ciclo * 60})`} opacity={1 - ciclo}
            d="M0,-18 C10,-2 12,6 0,14 C-12,6 -10,-2 0,-18 Z" fill="#7fd3ff" stroke="#2a6f9e" strokeWidth={3} />
        );
      }));
    case 'zzz':
      return g(0, 0, [0, 1, 2].map((i) => {
        const ciclo = ((frame + i * 15) % 45) / 45;
        return (
          <text key={i} x={420 + ciclo * 50} y={210 - ciclo * 110} fontFamily="LionSans" fontSize={34 + i * 6}
            fill="#ffffff" stroke="#1d1452" strokeWidth={2} opacity={1 - ciclo}>Z</text>
        );
      }));
    case 'puntos':
      return g(440, 170, [0, 1, 2].map((i) => (
        <circle key={i} cx={i * 30} cy={0} r={11} fill="#ffffff" stroke="#40200e" strokeWidth={4}
          opacity={Math.floor(frame / 8) % 4 > i ? 1 : 0.2} />
      )));
    case 'bombillo': {
      const pulso = 1 + Math.sin(frame / 4) * 0.08;
      return g(455, 150, (
        <g transform={`scale(${pulso})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x={-4} y={-82} width={8} height={22} rx={4} fill="#ffd34d" transform={`rotate(${i * 45})`} />
          ))}
          <circle cx={0} cy={0} r={38} fill="#ffe680" stroke="#40200e" strokeWidth={5} />
          <rect x={-16} y={34} width={32} height={22} rx={6} fill="#8a8f9c" stroke="#40200e" strokeWidth={4} />
        </g>
      ));
    }
    case 'estrellas':
      return g(300, 330, Array.from({ length: 5 }, (_, i) => {
        const a = frame / 10 + (i * Math.PI * 2) / 5;
        return (
          <path key={i} transform={`translate(${Math.cos(a) * 190} ${Math.sin(a) * 70 - 170}) rotate(${frame * 6})`}
            d="M0,-20 L6,-6 L20,-6 L9,3 L13,18 L0,9 L-13,18 L-9,3 L-20,-6 L-6,-6 Z" fill="#ffd34d" stroke="#40200e" strokeWidth={3} />
        );
      }));
    case 'brillo':
      return g(440, 180, (
        <path transform={`rotate(${frame * 4}) scale(${0.8 + Math.abs(Math.sin(frame / 6)) * 0.4})`}
          d="M0,-34 L8,-8 L34,0 L8,8 L0,34 L-8,8 L-34,0 L-8,-8 Z" fill="#fff6b0" stroke="#40200e" strokeWidth={3} />
      ));
    default:
      return null;
  }
};

// claves: [[segundo, 'emocion', { pose, emote }], ...]. x, y: dónde quedan los pies. alto: alto de Lion en px.
export const LionAnimado = ({ claves, x = 540, y = 1880, alto = 1100, entrada = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = emocionEnFrame(claves, frame, fps);
  const esc = alto / LH;
  const llega = entrada ? Math.min(1, rebote(frame + 4)) : 1;   // entra desde abajo, ya visible en el frame 0
  const m = e.movimiento;
  const mc = e.movimientoCabeza;
  const sy = m.sy * (1 - 0.08 * e.anticipacion) * (1 + 0.06 * e.toma);
  const sx = 1 / Math.sqrt(sy);   // squash and stretch sin cambiar el volumen
  const cuerpo = `translateY(${m.dy + (1 - llega) * 600}px) rotate(${m.rot}deg) scale(${sx}, ${sy})`;
  const cabeza = `translateY(${-e.toma * 18 + e.anticipacion * 10}px) rotate(${mc.rot * 1.4 + e.toma * 5}deg)`;
  return (
    <div style={{ position: 'absolute', left: x - (LW * esc) / 2, top: y - PIES_Y * esc, width: LW, height: LH, transform: `scale(${esc})`, transformOrigin: '0 0' }}>
      <div style={{ position: 'absolute', inset: 0, transform: cuerpo, transformOrigin: `${LW / 2}px ${PIES_Y}px` }}>
        <Img src={staticFile(`lion/cuerpo-${e.pose}.png`)} style={{ position: 'absolute', left: 0, top: 0, width: LW, height: LH }} />
        <div style={{ position: 'absolute', inset: 0, transform: cabeza, transformOrigin: `${LW / 2}px ${CUELLO_Y}px` }}>
          <Img src={staticFile(`lion/cabeza-${e.cara}.png`)} style={{ position: 'absolute', left: 0, top: 0, width: LW, height: LH }} />
          <svg width={LW} height={LH} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
            <Emote tipo={e.emote} k={e.emoteK} frame={frame} />
          </svg>
        </div>
      </div>
    </div>
  );
};

export const tinteEnFrame = (claves, frame, fps) => emocionEnFrame(claves, frame, fps).tinte;
