// Escenas con barrido y confeti, para los reels con movimiento (ADR-037, ADR-038).
//
// En fácil: el video se parte en escenas y entre una y otra la imagen "barre" hacia un lado, borrosa, como cuando
// alguien pasa el celular rápido. Así no hay cortes secos ni fundidos lentos. El confeti sale en los momentos de
// alegría (cita agendada, el cierre).
//
// En técnico: cada escena es un <Sequence> que empieza medio barrido antes de su corte; translateX + blur durante el
// cruce. Cada dibujo recibe `seg`, el segundo dentro de su escena (0 en el corte, nunca negativo).
import React from 'react';
import { AbsoluteFill, Easing, Sequence, interpolate, useVideoConfig } from 'remotion';
import { azar, clamp, useSeg, DORADO, VERDE_OK } from './piezas';

const ConBarrido = ({ escena, primera, ultima, transicion, Dibujo }) => {
  const segLocal = useSeg() - (primera ? 0 : transicion / 2);
  const largo = escena.hasta - escena.desde;
  const suave = { ...clamp, easing: Easing.inOut(Easing.cubic) };
  const entra = primera ? 1 : interpolate(segLocal, [-transicion / 2, transicion / 2], [0, 1], suave);
  const sale = ultima ? 0 : interpolate(segLocal, [largo - transicion / 2, largo + transicion / 2], [0, 1], suave);
  const x = (1 - entra) * 1080 - sale * 1080;
  const borroso = 18 * (Math.sin(Math.PI * (1 - entra)) + Math.sin(Math.PI * sale));
  return (
    <AbsoluteFill style={{ transform: `translateX(${x}px)`, filter: borroso > 0.5 ? `blur(${borroso}px)` : 'none' }}>
      <Dibujo seg={Math.max(0, Math.min(largo, segLocal))} escena={escena} />
    </AbsoluteFill>
  );
};

/** escenas: [{ id, desde, hasta }]; dibujos: { id: Componente({ seg, escena }) }. */
export const EscenasConBarrido = ({ escenas, dibujos, transicion = 0.32 }) => {
  const { fps } = useVideoConfig();
  return escenas.map((e, i) => {
    const primera = i === 0;
    const ultima = i === escenas.length - 1;
    const desde = primera ? 0 : e.desde - transicion / 2;
    const hasta = ultima ? e.hasta : e.hasta + transicion / 2;
    return (
      <Sequence key={e.id} from={Math.round(desde * fps)} durationInFrames={Math.round((hasta - desde) * fps)}>
        <ConBarrido escena={e} primera={primera} ultima={ultima} transicion={transicion} Dibujo={dibujos[e.id]} />
      </Sequence>
    );
  });
};

const rc = azar(11);
const CONFETI = Array.from({ length: 70 }, () => ({ vx: rc() * 2 - 1, vy: -0.6 - rc(), c: ['#e12d37', DORADO, VERDE_OK, '#50a0ff', '#ffffff'][Math.floor(rc() * 5)], a: rc() * 360, t: 10 + rc() * 10 }));

/** Confeti que sale de (cx, cy) y cae; edad en segundos desde que explota. */
export const Confeti = ({ edad, cx, cy }) => {
  if (edad <= 0 || edad > 2.2) return null;
  return CONFETI.map((p, i) => {
    const x = cx + p.vx * 900 * edad;
    const y = cy + p.vy * 1100 * edad + 1300 * edad * edad;
    return <div key={i} style={{ position: 'absolute', left: x, top: y, width: p.t * 1.6, height: p.t * 0.8, background: p.c, opacity: Math.max(0, Math.min(1, 1.6 - edad / 1.4)), transform: `rotate(${p.a + edad * 400}deg)` }} />;
  });
};
