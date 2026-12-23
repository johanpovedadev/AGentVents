// Reel que enseña: "3 cosas que tu WhatsApp hace solo" (TOFU, ADR-037).
//
// En fácil: el celular muestra paso a paso dónde tocar. Un dedo toca la opción y deja una onda, el interruptor se
// prende, el mensaje se escribe solo letra por letra, se elige "Fuera del horario comercial" y al final se usa una
// respuesta rápida con "/horario". Lion abre preocupado por los mensajes de la noche, se le prende el bombillo y
// cierra celebrando con "Sígueme para más trucos". Nada de precio ni de venta: es para ganar seguidores.
//
// En técnico: mismas piezas que el reel de Navidad (kit/piezas.jsx y kit/escenas.jsx); los tiempos salen de
// guionTutorial.js. La pantalla del celular cambia de vista con un deslizamiento (translateX) como en la app real.
import React from 'react';
import { AbsoluteFill, Audio, interpolate, staticFile, useVideoConfig, Easing } from 'remotion';
import { LionAnimado } from '../lion/Lion';
import {
  LETRA, LETRA_TITULO, DORADO, clamp, resorte, Fondo, Titular, Subtitulos, Burbuja, Telefono, BarraApp, Interruptor, Dedo
} from '../kit/piezas';
import { EscenasConBarrido, Confeti } from '../kit/escenas';
import guion from './guionTutorial';

const { ESCENAS, SUBTITULOS, TRANSICION_S, MENU } = guion;
const FILA_Y = 230;
const FILA_ALTO = 120;
const suave = { ...clamp, easing: Easing.inOut(Easing.cubic) };

const camara = (seg, largo) => ({
  escala: interpolate(seg, [0, largo], [0.9, 0.98], suave),
  giro: Math.sin(seg * 0.9) * 1.2,
  centroY: interpolate(seg, [0, largo], [1080, 1040], suave)
});

const Cursor = ({ seg }) => <span style={{ display: 'inline-block', width: 4, height: 40, marginLeft: 3, background: Math.floor(seg * 2.5) % 2 ? 'transparent' : '#00a884', verticalAlign: 'middle' }} />;

// ---------- gancho: los mensajes de la noche ----------
const Gancho = ({ seg, escena }) => {
  const t = guion.escena('gancho');
  const titular = { texto: escena.titulares[0][1], edad: seg + 0.6 };
  const c = camara(seg, 3.2);
  return (
    <AbsoluteFill>
      <Fondo de="#0b1033" a="#1d1452" seg={seg} />
      <Telefono escala={c.escala + 0.04} giro={c.giro - interpolate(seg, [0, 1], [5, 0], clamp)} centroY={c.centroY} hora="11:40">
        <BarraApp titulo="Chats" />
        <div style={{ padding: '40px 22px' }}>
          {t.entrantes.map(([s, texto], i) => <Burbuja key={i} texto={texto} mio={false} hora={t.hora} edad={seg - s} />)}
        </div>
      </Telefono>
      <LionAnimado claves={escena.lion} x={840} y={1545} alto={560} />
      <Titular texto={titular.texto} edad={titular.edad} top={70} tam={70} acento={DORADO} resaltar={3} caja="rgba(123,47,247,0.92)" />
    </AbsoluteFill>
  );
};

// ---------- vistas de la pantalla ----------
const Menu = ({ seg, toque }) => (
  <>
    <BarraApp titulo="Herramientas" />
    {MENU.map((m, i) => {
      const elegida = toque && i === toque.fila && seg >= toque.seg;
      return (
        <div key={m} style={{ position: 'absolute', top: FILA_Y + i * FILA_ALTO, left: 0, right: 0, height: FILA_ALTO, display: 'flex', alignItems: 'center', padding: '0 50px', fontFamily: LETRA, fontSize: 38, color: '#e9edef', background: elegida ? 'rgba(0,168,132,0.22)' : 'transparent', borderBottom: '1px solid #1f2c34' }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: '#1f2c34', marginRight: 30 }} />
          {m}
        </div>
      );
    })}
  </>
);

const Ajustes = ({ seg, titulo, etiqueta, interruptor, texto, horarios, elige }) => {
  const { fps } = useVideoConfig();
  const escrito = guion.escrito(texto, seg);
  return (
    <>
      <BarraApp titulo={titulo} />
      <div style={{ position: 'absolute', top: 240, left: 50, right: 50, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: LETRA, fontSize: 36, color: '#e9edef' }}>
        {etiqueta}<Interruptor seg={seg} prende={interruptor} />
      </div>
      <div style={{ position: 'absolute', top: 350, left: 50, fontFamily: LETRA, fontSize: 28, color: '#8c9ba5' }}>Mensaje</div>
      <div style={{ position: 'absolute', top: 400, left: 40, right: 40, minHeight: 220, borderRadius: 22, background: '#1f2c34', padding: '24px 28px', fontFamily: LETRA, fontSize: 38, lineHeight: 1.35, color: '#e9edef', border: seg >= texto.desde ? '3px solid #00a884' : '3px solid transparent' }}>
        {escrito}{seg >= texto.desde - 0.3 ? <Cursor seg={seg} /> : null}
      </div>
      {horarios ? (
        <div style={{ position: 'absolute', top: 720, left: 0, right: 0 }}>
          <div style={{ padding: '0 50px 20px', fontFamily: LETRA, fontSize: 28, color: '#8c9ba5' }}>Horario</div>
          {horarios.map((h, i) => {
            const marcada = seg >= elige.seg ? i === elige.opcion : i === 0;
            const k = marcada && i === elige.opcion ? Math.min(1, resorte(seg - elige.seg, fps, { damping: 9, stiffness: 260 })) : 1;
            return (
              <div key={h} style={{ height: 110, display: 'flex', alignItems: 'center', padding: '0 50px', fontFamily: LETRA, fontSize: 36, color: '#e9edef' }}>
                <div style={{ width: 44, height: 44, borderRadius: 22, border: `4px solid ${marcada ? '#00a884' : '#8c9ba5'}`, marginRight: 30, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {marcada ? <div style={{ width: 22 * k, height: 22 * k, borderRadius: 11, background: '#00a884' }} /> : null}
                </div>
                {h}
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
};

// ---------- paso 1: bienvenida (menú y luego ajustes) ----------
const Bienvenida = ({ seg, escena }) => {
  const c = camara(seg, 5);
  const pasa = interpolate(seg, [escena.toque.seg + 0.2, escena.toque.seg + 0.55], [0, 1], suave);
  return (
    <AbsoluteFill>
      <Fondo de="#00a884" a="#005bea" seg={seg + 3} deriva={0.6} />
      <Telefono escala={c.escala} giro={c.giro} centroY={c.centroY}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateX(${-pasa * 860}px)` }}><Menu seg={seg} toque={escena.toque} /></div>
        <div style={{ position: 'absolute', inset: 0, transform: `translateX(${(1 - pasa) * 860}px)`, background: '#0b141a' }}>
          <Ajustes seg={seg} titulo="Mensaje de bienvenida" etiqueta="Enviar mensaje de bienvenida" interruptor={escena.interruptor} texto={escena.texto} />
        </div>
        <Dedo seg={seg} toca={escena.toque.seg} x={430} y={FILA_Y + escena.toque.fila * FILA_ALTO + 60} />
        <Dedo seg={seg} toca={escena.interruptor} x={755} y={270} />
      </Telefono>
      <Titular texto={escena.titulares[0][1]} edad={seg} top={70} tam={70} acento="#ffffff" resaltar={0} caja="rgba(0,60,50,0.92)" />
    </AbsoluteFill>
  );
};

// ---------- paso 2: ausencia ----------
const Ausencia = ({ seg, escena }) => {
  const c = camara(seg, 5.2);
  return (
    <AbsoluteFill>
      <Fondo de="#7b2ff7" a="#f107a3" seg={seg + 8} deriva={-0.6} />
      <Telefono escala={c.escala} giro={c.giro} centroY={c.centroY - interpolate(seg, [3, 4], [0, 60], suave)}>
        <Ajustes seg={seg} titulo="Mensaje de ausencia" etiqueta="Enviar mensaje de ausencia" interruptor={escena.interruptor} texto={escena.texto} horarios={escena.horarios} elige={escena.elige} />
        <Dedo seg={seg} toca={escena.interruptor} x={755} y={270} />
        <Dedo seg={seg} toca={escena.elige.seg} x={420} y={720 + 70 + escena.elige.opcion * 110 + 55} />
      </Telefono>
      <Titular texto={escena.titulares[0][1]} edad={seg} top={70} tam={70} acento="#ffffff" resaltar={0} caja="rgba(70,10,110,0.92)" />
    </AbsoluteFill>
  );
};

// ---------- paso 3: respuestas rápidas ----------
const Rapidas = ({ seg, escena }) => {
  const { fps } = useVideoConfig();
  // Cámara más atrás: la barra para escribir queda por encima de los subtítulos.
  const c = { escala: interpolate(seg, [0, 4.2], [0.78, 0.83], suave), giro: Math.sin(seg * 0.9) * 1.2, centroY: 885 };
  const enviado = seg >= escena.enviada;
  const atajo = enviado ? '' : guion.escrito(escena.atajo, seg);
  const sug = seg >= escena.sugerencia && !enviado ? Math.min(1, resorte(seg - escena.sugerencia, fps, { damping: 11, stiffness: 240 })) : 0;
  return (
    <AbsoluteFill>
      <Fondo de="#ff6a00" a="#ee0979" seg={seg + 13} deriva={0.5} />
      <Telefono escala={c.escala} giro={c.giro} centroY={c.centroY}>
        <BarraApp titulo="Clienta nueva" sub="en línea" avatar="C" />
        <div style={{ padding: '40px 22px' }}>
          <Burbuja texto="Hola, ¿qué horario tienen?" mio={false} hora="7:15 p. m." edad={seg + 1} />
          <Burbuja texto={escena.respuesta} mio hora="7:15 p. m." edad={seg - escena.enviada} ticks={seg - escena.enviada > 0.5 ? 3 : 2} />
        </div>
        {sug > 0 ? (
          <div style={{ position: 'absolute', left: 22, right: 22, bottom: 140, borderRadius: 22, background: '#233138', padding: '22px 28px', fontFamily: LETRA, color: '#e9edef', transform: `translateY(${(1 - sug) * 60}px)`, opacity: sug, boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
            <div style={{ fontSize: 32, fontWeight: 700, color: '#00a884' }}>{escena.atajo.valor}</div>
            <div style={{ fontSize: 32, marginTop: 6 }}>{escena.respuesta}</div>
          </div>
        ) : null}
        <div style={{ position: 'absolute', left: 18, right: 120, bottom: 30, height: 90, borderRadius: 45, background: '#1f2c34', display: 'flex', alignItems: 'center', padding: '0 34px', fontFamily: LETRA, fontSize: 38, color: atajo ? '#e9edef' : '#8c9ba5' }}>
          {atajo || 'Mensaje'}{!enviado && seg >= escena.atajo.desde - 0.3 ? <Cursor seg={seg} /> : null}
        </div>
        <div style={{ position: 'absolute', right: 18, bottom: 30, width: 90, height: 90, borderRadius: 45, background: '#00a884' }} />
        <Dedo seg={seg} toca={escena.toque.seg} x={430} y={1560 - 140 - 70} />
      </Telefono>
      <Titular texto={escena.titulares[0][1]} edad={seg} top={70} tam={70} acento="#ffffff" resaltar={0} caja="rgba(120,20,40,0.92)" />
    </AbsoluteFill>
  );
};

// ---------- cierre: síguelo ----------
const Cierre = ({ seg, escena }) => {
  const { fps } = useVideoConfig();
  const k = resorte(seg - 0.5, fps, { damping: 9, stiffness: 180 });
  const pulso = 1 + 0.04 * Math.sin((seg - 0.5) * 7);
  const brillo = (((seg - 0.5) % 1.8) / 1.8) * 1100 - 200;
  const debajo = interpolate(seg, [0.9, 1.3], [0, 1], clamp);
  return (
    <AbsoluteFill>
      <Fondo de="#ffb000" a="#ff3d57" seg={seg + 17} deriva={1} />
      <Titular texto={escena.titulares[0][1]} edad={seg} top={150} tam={84} acento={DORADO} caja="rgba(60,15,20,0.9)" />
      <LionAnimado claves={escena.lion} x={540} y={1230} alto={760} />
      <div style={{ position: 'absolute', left: 110, top: 1275, width: 860, height: 170, borderRadius: 85, background: 'white', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: LETRA_TITULO, fontSize: 64, color: '#3c0f14', transform: `scale(${(0.5 + 0.5 * k) * pulso})`, opacity: seg > 0.5 ? Math.min(1, k * 2) : 0, boxShadow: '0 16px 40px rgba(0,0,0,0.3)' }}>
        {escena.boton}
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: brillo, width: 70, background: 'rgba(255,205,90,0.55)', transform: 'skewX(-20deg)' }} />
      </div>
      <div style={{ position: 'absolute', top: 1480, left: 0, right: 0, textAlign: 'center', fontFamily: LETRA, fontWeight: 600, fontSize: 44, color: 'white', opacity: debajo }}>{escena.debajo}</div>
      <Confeti edad={seg - 1.0} cx={540} cy={700} />
    </AbsoluteFill>
  );
};

const DIBUJOS = { gancho: Gancho, bienvenida: Bienvenida, ausencia: Ausencia, rapidas: Rapidas, cierre: Cierre };

export const TutorialWhatsApp = ({ conSonido = true }) => (
  <AbsoluteFill style={{ background: 'black' }}>
    <EscenasConBarrido escenas={ESCENAS} dibujos={DIBUJOS} transicion={TRANSICION_S} />
    <Subtitulos lista={SUBTITULOS} />
    {conSonido ? <Audio src={staticFile('tutorial/sonido-tutorial.wav')} /> : null}
  </AbsoluteFill>
);
