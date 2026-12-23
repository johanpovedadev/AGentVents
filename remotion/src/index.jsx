// Punto de entrada de Remotion: registra las dos versiones del video.
import React from 'react';
import { Composition, continueRender, delayRender, registerRoot, staticFile } from 'remotion';
import { FUENTE, MiHistoria } from './MiHistoria';
import { LionActua, LionHoja } from './Expresiones';
import tomasModulo from './tomas';
import { LETRA, LETRA_TITULO, NavidadMovimiento } from './navidad/Navidad';
import guionNavidad from './navidad/guionNavidad';
import { TutorialWhatsApp } from './tutorial/Tutorial';
import guionTutorial from './tutorial/guionTutorial';

const { FPS, duracionEnFrames } = tomasModulo;

// La fuente va dentro del proyecto para que el video se vea igual en cualquier equipo.
const espera = delayRender('Cargando la fuente');
new FontFace(FUENTE, `url(${staticFile('DejaVuSans-Bold.ttf')})`).load()
  .then((f) => { document.fonts.add(f); continueRender(espera); })
  .catch((e) => { console.error(e); continueRender(espera); });

// Letra Inter (licencia OFL, ver public/fuentes/LICENCIA.txt) para los videos con movimiento (ADR-037).
const esperaInter = delayRender('Cargando Inter');
Promise.all([
  new FontFace(LETRA, `url(${staticFile('fuentes/Inter-Regular.otf')})`, { weight: '400' }).load(),
  new FontFace(LETRA, `url(${staticFile('fuentes/Inter-SemiBold.otf')})`, { weight: '600' }).load(),
  new FontFace(LETRA, `url(${staticFile('fuentes/Inter-Bold.otf')})`, { weight: '700' }).load(),
  new FontFace(LETRA_TITULO, `url(${staticFile('fuentes/InterDisplay-ExtraBold.otf')})`).load()
]).then((fs) => { fs.forEach((f) => document.fonts.add(f)); continueRender(esperaInter); })
  .catch((e) => { console.error(e); continueRender(esperaInter); });

const Raiz = () => (
  <>
    <Composition id="MiHistoriaCorto" component={MiHistoria} defaultProps={{ version: 'corto' }}
      durationInFrames={duracionEnFrames('corto')} fps={FPS} width={1080} height={1920} />
    <Composition id="MiHistoriaLargo" component={MiHistoria} defaultProps={{ version: 'largo' }}
      durationInFrames={duracionEnFrames('largo')} fps={FPS} width={1080} height={1920} />
    <Composition id="NavidadMovimiento" component={NavidadMovimiento} defaultProps={{ conSonido: true }}
      durationInFrames={guionNavidad.duracionEnFrames()} fps={guionNavidad.FPS} width={1080} height={1920} />
    <Composition id="TutorialWhatsApp" component={TutorialWhatsApp} defaultProps={{ conSonido: true }}
      durationInFrames={guionTutorial.duracionEnFrames()} fps={guionTutorial.FPS} width={1080} height={1920} />
    <Composition id="LionActua" component={LionActua}
      durationInFrames={15 * FPS} fps={FPS} width={1080} height={1920} />
    <Composition id="LionHoja" component={LionHoja}
      durationInFrames={1} fps={FPS} width={1920} height={1080} />
  </>
);

registerRoot(Raiz);
