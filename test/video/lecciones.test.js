const test = require('node:test');
const assert = require('node:assert/strict');
const l = require('../../services/video/lecciones');

test('lecciones: el primer video queda con sus números y las reglas que salen de ellos, marcadas como hipótesis', () => {
  assert.equal(l.PRIMER_VIDEO.gancho, 'Vivía AMARRADO a mi negocio');
  assert.deepEqual([l.PRIMER_VIDEO.metricas.vistas, l.PRIMER_VIDEO.metricas.promedioS, l.PRIMER_VIDEO.metricas.omisionesPct, l.PRIMER_VIDEO.duracionS], [187, 7, 100, 45]);
  const v = l.leccionesVigentes();
  assert.deepEqual(v.map((x) => x.id), ['gancho-dolor', 'movimiento-inicial', 'duracion-corta', 'mensaje-conecta', 'seguir-midiendo']);
  assert.ok(v.filter((x) => x.id !== 'seguir-midiendo').every((x) => x.estado === 'hipótesis'));
  v[0].regla = 'cambiada';
  assert.notEqual(l.LECCIONES[0].regla, 'cambiada', 'devuelve copias');
  const p = l.promptLecciones();
  assert.match(p, /dolor del que mira/);
  assert.match(p, /entre 15 y 20 segundos/);
  assert.doesNotMatch(p, /reel de prueba/, 'lo de medir es para el salón, no para la IA');
});

test('lecciones: no usar la historia en primera persona y avisar cuando el video es largo', () => {
  assert.equal(l.tipoPermitido('historia'), false);
  assert.equal(l.tipoPermitido('pregunta'), true);
  assert.equal(l.esHistoria('Vivía AMARRADO a mi negocio'), true);
  assert.equal(l.esHistoria('Yo también perdía clientes'), true);
  assert.equal(l.esHistoria('¿Cuántas citas pierdes por contestar tarde?'), false);
  assert.equal(l.esHistoria(''), false);
  assert.deepEqual(l.revisarConLecciones({ titular: '¿Contestas tarde?', duracionS: 18 }), []);
  assert.deepEqual(l.revisarConLecciones({ duracionS: 'x' }), []);
  assert.deepEqual(l.revisarConLecciones(), []);
  assert.deepEqual(l.revisarConLecciones({ titular: 'Vivía amarrado', duracionS: 44.6 }), [
    'dura 45 s y la lección del primer video dice 15 a 20 s',
    'el gancho habla de Lion en primera persona; la lección dice hablar del dolor del que mira'
  ]);
});

test('embudo: tutorial si en los últimos 3 videos no hubo uno; si no, la etapa que sigue', () => {
  assert.equal(l.etapaSiguiente(), 'atraer');
  assert.equal(l.etapaSiguiente(null), 'atraer');
  assert.equal(l.etapaSiguiente(['contestar WhatsApp', null, 'agenda y citas']), 'atraer');
  assert.equal(l.etapaSiguiente([l.TEMA_TUTORIAL]), 'identificar');
  assert.equal(l.etapaSiguiente(['contestar WhatsApp', l.TEMA_TUTORIAL]), 'autoridad');
  assert.equal(l.etapaSiguiente(['agenda y citas', 'contestar WhatsApp', l.TEMA_TUTORIAL]), 'atraer');
  assert.equal(l.etapaSiguiente([null, l.TEMA_TUTORIAL]), 'identificar', 'un tema sin etapa no cuenta');
  assert.equal(l.etapaSiguiente(['contestar WhatsApp', 'x', 'y', l.TEMA_TUTORIAL]), 'atraer', 'solo mira los últimos 3');
  assert.equal(l.etapaDeTema('nada'), null);
  assert.deepEqual(l.ORDEN_EMBUDO.map((e) => l.EMBUDO[e].sigla), ['TOFU', 'MOFU', 'BOFU']);
  assert.equal(l.etapaSiguiente(['clientes que faltan', l.TEMA_TUTORIAL]), 'autoridad', 'cualquier tema de MOFU cuenta como MOFU');
  assert.equal(l.etapaSiguiente(['día a día del negocio', l.TEMA_TUTORIAL]), 'atraer', 'después de BOFU vuelve a TOFU');
  assert.equal(l.temaParaEtapa('identificar', 'trabajar solo'), 'trabajar solo');
  assert.equal(l.temaParaEtapa('identificar', 'agenda y citas'), 'contestar WhatsApp');
  assert.equal(l.temaParaEtapa('otra', 'x'), 'x');
  assert.equal(l.temaParaEtapa(null, undefined), null);
});

test('registroCrm: el video y su medición en el formato del registro de videos de Lion Platform', () => {
  const { post, metricas } = l.registroCrm();
  assert.deepEqual(post, {
    platform: 'INSTAGRAM',
    topic: 'Primer video con IA: Vivía AMARRADO a mi negocio',
    body: 'reel de prueba, con publicación cruzada en Facebook. Lion quieto sobre fondo oscuro con el titular arriba; después fotos de viajes. Dura 45 s.',
    pillar: 'EDUCATIVO',
    status: 'PUBLISHED',
    scheduledFor: '2026-12-20',
    hookText: 'Vivía AMARRADO a mi negocio'
  });
  assert.deepEqual({ ...metricas, note: undefined }, {
    capturedAt: '2026-12-21T10:00:00Z', views: 187, viewers: 2, likes: 2, comments: 0, shares: 0, saves: 1, avgWatchSeconds: 7, source: 'pantallazo-johan', note: undefined
  });
  assert.ok(metricas.note.length <= 500);
  assert.match(metricas.note, /^Medido por Johan el 2026-12-21\. Cae de 100 %/);
});

function crm({ posts = [], historial = [], falla = null, lanza = false } = {}) {
  const llamadas = [];
  const r = (paso, data) => (falla === paso ? { success: false, error: `${paso} 500` } : { success: true, data });
  return {
    llamadas,
    listContentPosts: async () => { if (lanza) throw new Error('sin red'); llamadas.push('listar'); return r('listar', posts); },
    createContentPost: async (p) => { llamadas.push(['crear', p.hookText]); return r('crear', { id: 31, ...p }); },
    listContentMetrics: async (id) => { llamadas.push(['historial', id]); return r('historial', historial); },
    recordContentMetrics: async (id, m) => { llamadas.push(['medir', id, m.views]); return r('medir', { id: 1 }); }
  };
}

test('registrarEnCrm: lo crea y le guarda la medición una sola vez', async () => {
  const nuevo = crm();
  const r = await l.registrarEnCrm({ client: nuevo });
  assert.deepEqual(r, { success: true, data: { postId: 31, creado: true, medicionNueva: true } });
  assert.deepEqual(nuevo.llamadas, ['listar', ['crear', 'Vivía AMARRADO a mi negocio'], ['historial', 31], ['medir', 31, 187]]);
  assert.match(l.lineaCrm(r), /📒 El primer video quedó en el registro de videos del CRM .*\(#31\)/);

  const yaEsta = crm({ posts: [{ id: 9, platform: 'FACEBOOK', hookText: 'Vivía AMARRADO a mi negocio' }, { id: 4, platform: 'INSTAGRAM', hookText: 'vivía amarrado a MI NEGOCIO' }], historial: [{ source: 'pantallazo-johan' }] });
  const r2 = await l.registrarEnCrm({ client: yaEsta });
  assert.deepEqual(r2.data, { postId: 4, creado: false, medicionNueva: false });
  assert.deepEqual(yaEsta.llamadas, ['listar', ['historial', 4]], 'ni lo repite ni vuelve a medir');
  assert.equal(l.lineaCrm(r2), '', 'si no hubo nada nuevo no ensucia el resumen');

  const sinMedir = crm({ posts: [{ id: 4, platform: 'INSTAGRAM', hookText: 'Vivía AMARRADO a mi negocio' }], historial: [{ source: 'instagram' }] });
  assert.deepEqual((await l.registrarEnCrm({ client: sinMedir })).data, { postId: 4, creado: false, medicionNueva: true });
  const otro = crm({ posts: null, historial: null });
  assert.equal((await l.registrarEnCrm({ client: otro })).success, true, 'listas vacías no rompen');
});

test('registrarEnCrm: cualquier falla se cuenta y no tumba la jornada', async () => {
  for (const paso of ['listar', 'crear', 'historial', 'medir']) {
    const r = await l.registrarEnCrm({ client: crm({ falla: paso }) });
    assert.equal(r.success, false);
    assert.equal(r.error, `No pude dejar el primer video en el CRM: ${paso} 500`);
    assert.equal(l.lineaCrm(r), `⚠️ ${r.error}`);
  }
  assert.match((await l.registrarEnCrm({ client: crm({ lanza: true }) })).error, /sin red/);
  const raro = crm();
  raro.listContentPosts = async () => ({ success: false });
  assert.match((await l.registrarEnCrm({ client: raro })).error, /sin respuesta/);
  assert.equal(l.lineaCrm(null), '');
});
