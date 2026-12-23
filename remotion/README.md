# Videos de Lion con Remotion (prueba)

**Explicado fácil:** Remotion arma el video como si fuera una página web. Cada toma es un pedacito de pantalla
(un "componente") y para cada cuadro del video le decimos dónde va Lion, qué tan grande va el texto o cuánto lleva
el contador. Un navegador sin ventana toma la foto de cada cuadro y al final las une en un MP4.

**Términos técnicos:** Remotion es React para video. Cada escena es un componente que lee `useCurrentFrame()`, las
animaciones salen de `spring()` e `interpolate()`, y `remotion render` captura cada frame con Chromium headless y lo
codifica con FFmpeg. Para recordarlo: "el video es una página que se fotografía 30 veces por segundo".

## Qué hay aquí

- `src/tomas.js`: el guion de las dos versiones de "mi historia" (corta de 18 s y larga de 45 s), solo datos.
  Lo prueba `test/remotionTomas.test.js` desde la raíz con `pnpm test`, sin navegador.
- `src/MiHistoria.jsx`: las escenas (gancho, chat, Lion, contador, 15 chats, reloj, playa, lista, frase y CTA).
- `src/index.jsx`: registra las composiciones `MiHistoriaCorto` y `MiHistoriaLargo` (1080x1920, 30 fps).
- `public/`: los recortes de Lion y la fuente DejaVu Sans Bold. **Ninguna foto de personas.**

## Cómo armarlo

```bash
cd remotion
npm install
npx remotion render src/index.jsx MiHistoriaCorto out/mi-historia-remotion-corto.mp4
npx remotion render src/index.jsx MiHistoriaLargo out/mi-historia-remotion-45s.mp4
```

Remotion descarga su propio Chromium la primera vez. Si la red no lo deja, se le pasa uno con
`--browser-executable=/ruta/a/chromium`. En la nube se usó el del paquete `@sparticuz/chromium`.
`npx remotion studio src/index.jsx` abre un editor en el navegador para ver los cambios en vivo.

Este paquete va aparte del agente: tiene su propio `package.json` y no entra al CI ni a la imagen del servidor.

## ADR-031: probar Remotion para los videos de Lion (21 dic 2026)

**Contexto.** Los videos de hoy se arman con Python y FFmpeg cuadro por cuadro. Funcionan, pero el primer segundo
casi no se mueve y cada efecto nuevo hay que dibujarlo a mano. Johan quiso probar Remotion con el mismo video
"mi historia" para compararlo lado a lado.

**Decisión.** Una prueba aislada en `remotion/`, sin tocar `services/video`. Mismo guion, cortes cada 3 s, solo
Lion (sin fotos), sin voz, y el gancho le habla al dueño de negocio ("¿Tu negocio se para si tú no estás?") en vez
de hablar en primera persona.

**Resultado de la prueba.** Del segundo 0 al 0,5 la imagen cambia 23,9 puntos en Remotion contra 2,9 en la versión
de FFmpeg (diferencia media de grises): arranca con mucho más movimiento. Armar 45 s tomó 1 min 27 s en 4 núcleos.

**Licencia.** La licencia gratis de Remotion cubre a personas y empresas de hasta 3 personas, con uso comercial
ilimitado (https://www.remotion.dev/docs/license). Si el negocio crece a 4 personas o más, hay que pagar la licencia
de empresa.

**Riesgos y cosas sin confirmar.**
- Necesita Chromium: en Oracle o en GitHub Actions hay que instalarlo o dejar que Remotion lo descargue.
- Pesa más: 25 MB por 45 s contra 2,4 MB del video de hoy. TikTok lo acepta, y se puede bajar con `--crf`.
- Falta conectar la voz y los subtítulos sincronizados, y decidir si reemplaza a FFmpeg o solo arma algunos formatos.

## Lion con emociones (21 dic 2026)

**Explicado fácil:** Lion ahora está partido en dos calcomanías, la cabeza y el cuerpo. Tiene 11 caras y 4 poses.
Cuando cambia de emoción no salta de golpe: primero se encoge y cierra los ojos un instante, cambia de cara y rebota
al llegar, como en los dibujos animados. Parpadea solo y junto a la cabeza le sale un adorno: un "!", gotas de sudor,
"zzz", un bombillo, estrellas.

**Términos técnicos:** animación por capas (cut-out animation) con anticipación, take con sobrepaso (overshoot),
squash and stretch que conserva el volumen y follow-through (la cabeza va 3 frames detrás del cuerpo). Cada frame es
una función pura del tiempo, así que el render en paralelo no parpadea. Para recordarlo: "se encoge, cambia, rebota".

| emoción | cara | pose | adorno |
|---|---|---|---|
| neutral | sonrisa | brazos abajo | — |
| hablando | boca abierta y cerrada | saluda | — |
| feliz | ojos ^ ^, risa grande | saluda | brillo |
| sorprendido | ojos grandes, boca O | brazos abajo | ! |
| preocupado | cejas arriba al centro, boca temblorosa | con el celular | gotas de sudor |
| cansado | párpados caídos, boca plana | con el celular | zzz |
| pensando | mira arriba, una ceja arriba | brazos abajo | ... |
| idea | ojos ^ ^, risa grande | saluda | bombillo |
| celebrando | ojos de estrella | brazos arriba | estrellas |
| decidido | ceño firme, media sonrisa | brazos abajo | — |
| picaro | guiño | saluda | brillo |

- `tools/dibujarLionExpresiones.py`: dibuja las capas en `public/lion/` (cabezas `cabeza-*.png`, cuerpos `cuerpo-*.png`).
  Tarda unos 8 minutos; los PNG ya están en el repo.
- `src/lion/emociones.js`: las recetas de cada emoción y `emocionEnFrame(claves, frame)`, solo cuentas.
- `src/lion/Lion.jsx`: `<LionAnimado claves={[[0, 'cansado'], [1.5, 'sorprendido']]} />`.
- `src/estilos.js`: 4 estilos (vivo, papel, pizarra, noche), uno por etapa del embudo (TOFU vivo, MOFU noche,
  BOFU papel), la lista de cosas prohibidas y `promptGuionPorTomas()` para pedirle a la IA un guion por tomas de 3 s
  con las emociones de Lion.
- `src/Expresiones.jsx`: la muestra `LionActua` (15 s, 5 tomas) y la hoja `LionHoja` con todas las caras.

```bash
npx remotion render src/index.jsx LionActua out/lion-expresiones-muestra.mp4
npx remotion still src/index.jsx LionHoja out/hoja.png
```

## ADR-033: emociones de Lion, estilos y prompts tomados de tres colecciones públicas (21 dic 2026)

**Contexto.** Johan aprobó usar como referencia tres colecciones públicas de videos hechos con código, para que Lion
actúe con emociones y la oficina reutilice estilos y prompts.

**Qué se leyó y qué se tomó** (se leyó el código y las licencias; no se ejecutó ningún script de esos repositorios):

| colección | licencia | qué se tomó |
|---|---|---|
| ClaudeAnimationBase (John Heibel) | MIT | La idea de emoción = cara + color + movimiento + reacción; cambiar de emoción con anticipación y rebote, nunca de golpe; nada se queda quieto; principios de animación. Código propio, ni una línea copiada. |
| Opus Video Prompts (joeseesun) | sin licencia | Solo ideas de cómo pedir: guion por tomas antes del código, lista de prohibidos, cada frame depende solo del tiempo, revisar cuadros sueltos antes de armar. Ningún texto copiado: sin licencia, todos los derechos son del autor. |
| Awesome Opus 5.5 Videos (yihui-dev) | MIT (la colección; cada prompt es de su autor) | Cuáles técnicas usa la mayoría (canvas, SVG, Three.js) y la estructura de los prompts de explicadores. Ningún prompt copiado. |

**Decisión.** Lion por capas con 11 emociones y 4 poses, emociones con anticipación y rebote, 4 estilos atados al
embudo y una plantilla de guion propia en español. No se instaló ni se usa ningún paquete de esos repositorios.

**Riesgos y cosas sin confirmar.**
- La oficina todavía no usa `promptGuionPorTomas()` ni las emociones: falta conectarlo al guionista y al armado.
- Los párpados de "cansado" y "decidido" se notan un poco con luz fuerte.
- Las caras se dibujan con Python y tardan unos 8 minutos en volver a salir.

## ADR-036: reel con movimiento — el chat se escribe solo (23 dic 2026)

**Explicado fácil:** Johan vio el reel de Navidad "muy plano": las tomas eran fotos fijas con texto. Este reel cuenta
lo mismo, pero nada entra quieto. El chat se ve desde el celular de la clienta: le llega la notificación, ella escribe,
sale "escribiendo…", los mensajes rebotan al entrar y sus chulitos pasan de gris a azul. Cuando queda la cita, sale un
sello verde y la cámara tiembla un poquito. Lion cae con rebote y cambia de cara, las escenas pasan con un barrido
borroso, los subtítulos se pintan palabra por palabra (como karaoke) y hay música y efectos de sonido.

**Términos técnicos:** composición `NavidadMovimiento` (`src/navidad/Navidad.jsx`). La línea de tiempo vive en datos
(`src/navidad/guionNavidad.js`, probada con `node:test`): el componente solo dibuja lo que dicen sus funciones puras
(`estadoTick`, `escribiendoEn`, `palabrasDichas`…). Animación con `spring()`/`interpolate()`, cámara = `transform`
sobre el contenedor del celular, transición = cada `<Sequence>` empieza medio barrido antes del corte (`translateX`
+ `blur`). El sonido lo arma `tools/sonidoNavidad.py` con síntesis (numpy), leyendo los tiempos del mismo guion, así
imagen y sonido nunca se descuadran. Truco para recordarlo: "el guion manda, el dibujo obedece".

**Cómo armarlo**

```bash
python3 tools/sonidoNavidad.py            # solo si cambian los tiempos del guion
cd remotion && npm install
npx remotion render src/index.jsx NavidadMovimiento out/navidad-movimiento.mp4
```

**Resultado (medido en gris a 135x240):** movimiento medio entre cuadros 3,63 contra 0,95 del reel de Navidad hecho
con Python; cuadros casi quietos 0 % contra 70 %; cambio en el primer medio segundo 12,8 contra 4,8. Render de 15 s:
unos 2 minutos en 4 núcleos, 8 MB.

**Licencias.** Letra Inter (SIL OFL 1.1, `public/fuentes/LICENCIA.txt`). Música y efectos hechos aquí, sin muestras
de nadie. Lion es dibujo propio. Sin precio ni oferta, y la cita del chat es el 26 (nada el 24 ni el 25).

**Pendiente.** Voz de Lion (Google TTS, como los demás); llevar las piezas (chat, subtítulos karaoke, barrido) a una
plantilla que use la oficina para el video diario; Chromium en Oracle si la oficina va a armar con Remotion allá.

## ADR-037: reel que enseña (TOFU) y piezas compartidas (23 dic 2026)

**Explicado fácil:** Johan quiere que los videos le enseñen algo útil a su público (dueños de negocios con citas)
para que lo sigan. Este reel enseña "3 cosas que tu WhatsApp hace solo": en el celular, un dedo toca **Herramientas
→ Mensaje de bienvenida**, se prende el interruptor y el mensaje se escribe solo; luego **Mensaje de ausencia** con
**Fuera del horario comercial**, y al final una **respuesta rápida** con `/horario`. Lion abre preocupado por los
mensajes de la noche, se le prende el bombillo y cierra celebrando con "Sígueme para más trucos". No vende ni nombra
el agente: es la etapa "atraer" del embudo (ADR-030).

**Términos técnicos:** composición `TutorialWhatsApp` (`src/tutorial/`), 20,6 s. Las piezas que se repiten pasaron a
`src/kit/`: `piezas.jsx` (fondo con luces, titular palabra por palabra, subtítulos karaoke, celular, burbujas,
"escribiendo…", interruptor y dedo con onda), `escenas.jsx` (escenas con barrido y confeti) y `tiempo.js` (cuentas
puras: titular activo, texto que se escribe, karaoke). El reel de Navidad ahora usa las mismas piezas. Sonido con
`tools/sonidoTutorial.py`, que reutiliza las funciones de `tools/sonidoNavidad.py` y lee `guion.momentos()`. Truco
para recordarlo: "fichas de Lego: cada reel nuevo se arma con las mismas fichas".

Los pasos se tomaron de la guía oficial de WhatsApp Business (Herramientas → Mensaje de bienvenida, Mensaje de
ausencia con "Enviar siempre / Personalizar horario / Fuera del horario comercial", Respuestas rápidas con "/").
El celular es un dibujo propio, no una captura de la app.

```bash
python3 tools/sonidoTutorial.py
cd remotion && npx remotion render src/index.jsx TutorialWhatsApp out/tutorial-whatsapp.mp4
```
