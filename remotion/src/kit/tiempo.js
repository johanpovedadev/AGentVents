// Cuentas de tiempo que comparten los reels con movimiento (ADR-037). Sin React, para probarlas con node:test.
//
// En fácil: dado un segundo del video, dicen qué titular va, cuántas palabras del subtítulo ya se pintaron y
// cuántas letras de un texto ya se "escribieron". En técnico: funciones puras del tiempo (mismo segundo = mismo
// resultado), así cada cuadro se puede armar en paralelo.

/** Cuántas palabras del subtítulo [desde, hasta, texto] ya "se dijeron" (karaoke). */
function palabrasDichas([desde, hasta, texto], seg) {
  const total = texto.split(/\s+/).length;
  if (seg < desde) return 0;
  const k = (seg - desde) / ((hasta - desde) * 0.9);
  return Math.min(total, Math.floor(k * total) + 1);
}

/** Titular activo de una lista [[segundo, texto], ...], con cuánto lleva (edad < 0 = todavía no entra). */
function titularEn(titulares, segLocal) {
  let actual = null;
  for (const [s, texto] of titulares) if (segLocal >= s || actual === null) actual = { texto, edad: segLocal - s };
  return actual;
}

/** Texto que se escribe solo: las letras que ya se ven, a `porSeg` letras por segundo desde `desde`. */
function textoEscrito(texto, desde, seg, porSeg = 28) {
  if (seg < desde) return '';
  return texto.slice(0, Math.min(texto.length, Math.floor((seg - desde) * porSeg)));
}

/** Segundo en que termina de escribirse un texto. */
function finDeEscritura(texto, desde, porSeg = 28) {
  return desde + texto.length / porSeg;
}

module.exports = { palabrasDichas, titularEn, textoEscrito, finDeEscritura };
