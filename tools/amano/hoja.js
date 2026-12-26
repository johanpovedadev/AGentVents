// Hoja para revisar segundos sueltos: node hoja.js salida.jpg columnas seg1 seg2 ...
const fs = require('node:fs');
const { createCanvas, W, H, text } = require('../dia1/lib'), { cargar } = require('../dia1/personajes'), { cuadro } = require('./escenas');
(async () => {
  await cargar();
  const [, , salida, col, ...ts] = process.argv, n = +col, k = ts.length <= 8 ? 0.42 : 0.3, w = Math.round(W * k), h = Math.round(H * k);
  const hoja = createCanvas(n * w, Math.ceil(ts.length / n) * h), g = hoja.getContext('2d'), uno = createCanvas(W, H), c = uno.getContext('2d');
  ts.map(Number).forEach((t, i) => { cuadro(c, t); const x = (i % n) * w, y = Math.floor(i / n) * h; g.drawImage(uno, x, y, w - 4, h - 4); text(g, t.toFixed(2), x + 60, y + 30, 24); });
  fs.writeFileSync(salida, hoja.toBuffer('image/jpeg', 88));
})();
