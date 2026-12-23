// El repo es público: ningún archivo puede traer el celular real de un cliente o prospecto (Johan, 23 dic 2026).
// En fácil: esta prueba lee todos los archivos que van a GitHub y falla si encuentra un celular colombiano que
// parece de verdad. En las pruebas y ejemplos se usan números inventados que empiezan por 300 000 0…
// Técnico: escaneo de PII sobre `git ls-files` con una lista de permitidos (la línea pública de ventas de Johan).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const PERMITIDOS = new Set(['3138777115']); // 313 de Johan: es su línea pública de ventas
const RX = /(?<!\d)(?:\+?57[ -]?)?(3\d{2})[ -]?(\d{3})[ -]?(\d{4})(?!\d)/g;
const EXT = /\.(js|json|md|ts|tsx|py|txt|ya?ml|sh|html|csv)$/;

/** Un número "parece real" si no es de los inventados (muchos ceros, 1234567, o un dígito repetido 6 veces). */
function pareceReal(d) {
  if (PERMITIDOS.has(d)) return false;
  if (d.includes('00000') || d.includes('1234567') || d.includes('7654321') || /(\d)\1{5}/.test(d)) return false;
  return true;
}

function archivosDelRepo() {
  try {
    return execFileSync('git', ['ls-files'], { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    return null; // sin git (p. ej. una copia suelta): no hay qué revisar
  }
}

test('pareceReal distingue los inventados de los de verdad', () => {
  assert.equal(pareceReal('3000001101'), false);
  assert.equal(pareceReal('3001234567'), false);
  assert.equal(pareceReal('3138777115'), false);
  assert.equal(pareceReal('3157429816'), true);
});

test('ningún archivo del repo trae un celular real', (t) => {
  const archivos = archivosDelRepo();
  if (!archivos) return t.skip('no hay git');
  const hallados = [];
  for (const f of archivos) {
    if (!EXT.test(f) || f.includes('node_modules') || !fs.existsSync(path.join(RAIZ, f))) continue;
    const texto = fs.readFileSync(path.join(RAIZ, f), 'utf8');
    for (const m of texto.matchAll(RX)) {
      const d = m[1] + m[2] + m[3];
      // Nunca se muestra el número completo en el error: solo el principio y el final.
      if (pareceReal(d)) hallados.push(`${f}: ${d.slice(0, 3)}****${d.slice(-3)}`);
    }
  }
  assert.deepEqual(hallados, [], 'Cambia estos números por inventados (300 000 0…):\n' + hallados.join('\n'));
});
