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
