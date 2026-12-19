const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const r = require('../../services/publisher/reelsDePrueba');
const { TITULAR_POR_TIPO } = require('../../services/video/guion');

const licensed = async () => ({ success: true });

function dbCon({ publicados = [], conPruebas = [] } = {}) {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/es_prueba_de AS id/.test(sql)) return conPruebas;
      if (/INSERT INTO social\.video_job/.test(sql)) return [{ id: 900 + calls.length }];
      return publicados;
    }
  };
}

function maestro() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maestro-'));
  const f = path.join(dir, '2026-12-15_citas.mp4');
  fs.writeFileSync(f, 'v');
  return f;
}

test('ganadores: 2× o más de tu mediana, con al menos 3 videos con vistas', () => {
  assert.deepEqual(r.ganadores([{ views: 10 }, { views: null }]), []);
  const g = r.ganadores([{ id: 1, views: '100' }, { id: 2, views: 120 }, { id: 3, views: 500 }, { id: 4, views: 90 }]);
  assert.deepEqual(g.map((v) => [v.id, v.vsMediana]), [[3, 4.55]]);
  assert.deepEqual(r.ganadores([{ views: 0 }, { views: 0 }, { views: 0 }]), [], 'mediana 0 no sirve');
  assert.deepEqual(r.ganadores(undefined), []);
});

test('ganchosParaVersiones: primero los tipos que ganan en el banco, sin repetir el titular que ya tiene', () => {
  const banco = [{ validado: true, tipo: 'secreto', autor: 'a', score: 3, segmento: 'competencia' }];
  const g = r.ganchosParaVersiones(banco, TITULAR_POR_TIPO.pov, 2);
  assert.deepEqual(g.map((x) => x.tipo), ['secreto', 'error_comun']);
  assert.equal(r.ganchosParaVersiones([], TITULAR_POR_TIPO.error_comun, 1)[0].tipo, 'pov');
  assert.equal(r.ganchosParaVersiones([], null, 0).length, 1);
  assert.equal(r.nombreVersion('/x/2026-12-15_citas.mp4', 'error_comun'), '2026-12-15_citas_prueba-error-comun.mp4');
});

test('prepararReelsDePrueba: del ganador saca 2 versiones con otro gancho y las deja como reels de prueba', async () => {
  const archivo = maestro();
  const publicados = [
    { id: 1, titular: 'Uno', texto: 'T1', views: 100, archivo: '/no/esta.mp4' },
    { id: 2, titular: TITULAR_POR_TIPO.pov, texto: 'Texto ganador', tema: 'agenda y citas', views: 900, archivo },
    { id: 3, titular: 'Tres', views: 120 }
  ];
  const db = dbCon({ publicados });
  const corridas = [];
  const enBandeja = [];
  const res = await r.prepararReelsDePrueba({ tenantId: 1 }, {
    requireProduct: licensed, db, now: () => new Date('2026-12-19T12:00:00Z'),
    run: async (args) => { corridas.push(args); fs.writeFileSync(args[args.length - 1], 'version'); },
    cargarGanchos: async () => [{ validado: true, tipo: 'error_comun', autor: 'a', score: 4, segmento: 'cuenta_grande' }],
    enviarABandeja: (x) => { enBandeja.push(x); return path.basename(x.archivo); }
  });
  assert.equal(res.success, true);
  assert.equal(res.data.candidatos, 1);
  assert.deepEqual(res.data.versiones.map((v) => v.tipo), ['error_comun', 'secreto']);
  assert.equal(corridas.length, 2);
  assert.ok(corridas[0].includes(archivo));
  assert.deepEqual(enBandeja[0].redes, ['instagram']);
  assert.equal(enBandeja[0].prueba, 'MANUAL');
  assert.equal(enBandeja[0].texto, 'Texto ganador');
  const insert = db.calls.find((c) => /INSERT INTO social\.video_job/.test(c.sql));
  assert.equal(insert.params[5], 2, 'la versión apunta al video original');
  assert.equal(db.calls[0].params[1], '2026-12-05T12:00:00.000Z');
  assert.match(db.calls[0].sql, /es_prueba_de IS NULL/);
  const texto = r.formatReelsDePrueba(res);
  assert.match(texto, /"Abrí"|rindió [0-9.]+× tu normal/);
  assert.match(texto, /solo para quien no te sigue/);
});

test('prepararReelsDePrueba: validaciones, sin ganadores, ya probado, video ausente y falla de FFmpeg', async () => {
  assert.match((await r.prepararReelsDePrueba({})).error, /Falta el tenant/);
  assert.match((await r.prepararReelsDePrueba({ tenantId: 1, graduacion: 'ya' })).error, /MANUAL o SS_PERFORMANCE/);
  const sinLicencia = await r.prepararReelsDePrueba({ tenantId: 1 }, { requireProduct: async () => ({ success: false, error: 'sin licencia SOCIAL' }) });
  assert.match(sinLicencia.error, /licencia/);

  const pocos = await r.prepararReelsDePrueba({ tenantId: 1 }, { requireProduct: licensed, db: dbCon({ publicados: [{ id: 1, views: 5 }] }) });
  assert.match(pocos.data.avisos[0], /al menos 3 videos/);
  assert.match(r.formatReelsDePrueba(pocos), /ningún video tuyo rindió 2×/);

  const publicados = [{ id: 1, views: 100 }, { id: 2, views: 100 }, { id: 9, titular: 'Gana', views: 900, archivo: '/no/esta.mp4' }];
  const probado = await r.prepararReelsDePrueba({ tenantId: 1 }, { requireProduct: licensed, db: dbCon({ publicados, conPruebas: [{ id: 9 }] }) });
  assert.equal(probado.data.candidatos, 0);
  const ausente = await r.prepararReelsDePrueba({ tenantId: 1 }, { requireProduct: licensed, db: dbCon({ publicados }) });
  assert.match(ausente.data.avisos[0], /su video no está en este equipo/);
  const sinRuta = await r.prepararReelsDePrueba({ tenantId: 1 }, { requireProduct: licensed, db: dbCon({ publicados: publicados.map((p) => ({ ...p, archivo: null })) }) });
  assert.match(sinRuta.data.avisos[0], /sin ruta/);

  const archivo = maestro();
  const conArchivo = publicados.map((p) => (p.id === 9 ? { ...p, archivo } : p));
  const falla = await r.prepararReelsDePrueba({ tenantId: 1, versiones: 1, graduacion: 'ss_performance', salidaDir: path.dirname(archivo) }, {
    requireProduct: licensed, db: dbCon({ publicados: conArchivo }), run: async () => { throw new Error('sin ffmpeg'); }
  });
  assert.equal(falla.data.graduacion, 'SS_PERFORMANCE');
  assert.match(falla.data.avisos[0], /No pude armar la versión .*sin ffmpeg/);

  const auto = await r.prepararReelsDePrueba({ tenantId: 1, versiones: 1, graduacion: 'SS_PERFORMANCE' }, {
    requireProduct: licensed, db: dbCon({ publicados: conArchivo }), run: async () => {}, enviarABandeja: () => 'v.mp4'
  });
  assert.match(r.formatReelsDePrueba(auto), /Instagram pasa a tus seguidores el que funcione bien/);
  const sinDb = await r.prepararReelsDePrueba({ tenantId: 1, versiones: 1 }, {
    requireProduct: licensed, db: dbCon({ publicados: conArchivo }), run: async () => {}, enviarABandeja: () => 'v.mp4'
  });
  assert.equal(sinDb.success, true);
  assert.match(r.formatReelsDePrueba({ success: false, error: 'x' }), /Reels de prueba: x/);
});

test('scripts/reelsDePrueba: arma el texto y respeta la graduación', async () => {
  const { main } = require('../../scripts/reelsDePrueba');
  const out = await main(['--tenant', '1', '--graduacion', 'SS_PERFORMANCE'], { requireProduct: licensed, db: dbCon() });
  assert.equal(out.ok, true);
  assert.match(out.texto, /Reels de prueba/);
  const sinTenant = await main([], { requireProduct: licensed, db: dbCon() });
  assert.equal(typeof sinTenant.ok, 'boolean');
});
