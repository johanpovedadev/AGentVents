const test = require('node:test');
const assert = require('node:assert/strict');
const { main } = require('../../scripts/bancoGanchos');

const gancho = (id, autor, segmento) => ({ validado: true, tipo: 'error_comun', autor, score: 4, segmento, texto: 'El error', platformMediaId: id });

test('bancoGanchos: corre cuentas grandes, competencia y YouTube, junta los ganchos y sigue si una fuente falla', async () => {
  const pedidos = [];
  const findVirals = async (q) => {
    pedidos.push(q);
    if (q.fuente === 'youtube') return { success: false, error: 'Falta YOUTUBE_API_KEY' };
    return { success: true, data: { simulado: q.segmento === 'competencia', avisos: ['@x: personal'], ganchos: [gancho(q.segmento, q.segmento, q.segmento)] } };
  };
  const r = await main(['--tenant', '1', '--grandes', 'melisaescobarta,vilmanunez', '--competencia', 'rival', '--buscar', 'agendar citas'], { findVirals });
  assert.equal(r.ok, true);
  assert.deepEqual(pedidos.map((p) => [p.fuente, p.segmento]), [['instagram', 'cuenta_grande'], ['instagram', 'competencia'], ['youtube', 'competencia']]);
  assert.deepEqual(pedidos[0].cuentas, ['melisaescobarta', 'vilmanunez']);
  assert.deepEqual(pedidos[2].grandes, ['melisaescobarta', 'vilmanunez']);
  assert.match(r.texto, /SIMULADO/);
  assert.match(r.texto, /2 validados de 2/);
  assert.match(r.texto, /youtube \(competencia\): Falta YOUTUBE_API_KEY/);
  assert.match(r.texto, /@x: personal/);
});

test('bancoGanchos: sin cuentas ni búsqueda pide datos; sin licencia corta; un fallo de cuentas grandes se nombra', async () => {
  const antes = { g: process.env.VIRALES_CUENTAS_GRANDES, c: process.env.VIRALES_IG_CUENTAS, b: process.env.VIRALES_BUSCAR };
  delete process.env.VIRALES_CUENTAS_GRANDES; delete process.env.VIRALES_IG_CUENTAS; delete process.env.VIRALES_BUSCAR;
  try {
    const vacio = await main(['--tenant', '1'], { findVirals: async () => { throw new Error('no debía'); } });
    assert.equal(vacio.ok, false);
    assert.match(vacio.texto, /dame --grandes/);
    const sinLicencia = await main(['--grandes', 'a'], { findVirals: async () => ({ success: false, error: 'El tenant no tiene licencia SOCIAL' }) });
    assert.equal(sinLicencia.ok, false);
    assert.match(sinLicencia.texto, /licencia/);
    const falla = await main(['--grandes', 'a'], { findVirals: async () => ({ success: false, error: 'token' }) });
    assert.match(falla.texto, /instagram \(cuentas grandes\): token/);
    const sinGanchos = await main(['--grandes', 'a'], { findVirals: async () => ({ success: true, data: { simulado: false } }) });
    assert.match(sinGanchos.texto, /Todavía no hay ganchos validados/);
  } finally {
    for (const [k, v] of [['VIRALES_CUENTAS_GRANDES', antes.g], ['VIRALES_IG_CUENTAS', antes.c], ['VIRALES_BUSCAR', antes.b]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});
