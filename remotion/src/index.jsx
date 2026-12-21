// Punto de entrada de Remotion: registra las dos versiones del video.
import React from 'react';
import { Composition, continueRender, delayRender, registerRoot, staticFile } from 'remotion';
import { FUENTE, MiHistoria } from './MiHistoria';
import tomasModulo from './tomas';

const { FPS, duracionEnFrames } = tomasModulo;

// La fuente va dentro del proyecto para que el video se vea igual en cualquier equipo.
const espera = delayRender('Cargando la fuente');
new FontFace(FUENTE, `url(${staticFile('DejaVuSans-Bold.ttf')})`).load()
  .then((f) => { document.fonts.add(f); continueRender(espera); })
  .catch((e) => { console.error(e); continueRender(espera); });

const Raiz = () => (
  <>
    <Composition id="MiHistoriaCorto" component={MiHistoria} defaultProps={{ version: 'corto' }}
      durationInFrames={duracionEnFrames('corto')} fps={FPS} width={1080} height={1920} />
    <Composition id="MiHistoriaLargo" component={MiHistoria} defaultProps={{ version: 'largo' }}
      durationInFrames={duracionEnFrames('largo')} fps={FPS} width={1080} height={1920} />
  </>
);

registerRoot(Raiz);
