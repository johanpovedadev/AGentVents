const test = require('node:test');
const assert = require('node:assert/strict');
const { videoDelDia, formatVideoDelDia } = require('../../services/video/videoDelDia');
const { guionSimulado } = require('../../services/video/guion');

const ganador = { author: { handle: 'estudio_bri' }, score: 6.5, permalink: 'https://www.tiktok.com/@estudio_bri/video/1', explicacion: { tema: 'clientes que faltan' } };
const okVideo = (extra = {}) => async (opts, deps) => ({ success: true, data: { formato: 'personaje', aviso: null, archivo: 'data/videos/x.mp4', voz: 'simulada', duracionS: 12, clips: [], opts, deps, ...extra } });

test('videoDelDia: sin tenant da error', async () => {
  assert.match((await videoDelDia({})).error, /Falta el tenant/);
});

test('videoDelDia: toma el mejor viral, escribe el guion y arma el video con formato auto', async () => {
  let pedido;
  let aBandeja;
  const r = await videoDelDia(
    { tenantId: 1, terms: ['agendar citas'], hashtags: ['pilates'], carpeta: 'D:/Viajes', avatar: 'yo.mp4' },
    {
      findVirals: async (q) => { pedido = q; return { success: true, data: { simulado: true, ganadores: [ganador, { score: 2 }] } }; },
      escribirGuion: guionSimulado,
      produceVideo: okVideo({ jobId: 55 }),
      enviarABandeja: (x) => { aBandeja = x; return 'x.mp4'; },
      videoDeps: { db: 'base' }
    }
  );
  assert.equal(r.success, true);
  assert.deepEqual(pedido, { tenantId: 1, terms: ['agendar citas'], hashtags: ['pilates'], top: 3 });
  assert.equal(r.data.viral, ganador);
  assert.equal(r.data.guion.tema, 'clientes que faltan');
  assert.equal(r.data.video.opts.titular, r.data.guion.titular);
  assert.equal(r.data.video.opts.formato, 'auto');
  assert.equal(r.data.video.opts.avatar, 'yo.mp4');
  assert.deepEqual(r.data.video.deps, { db: 'base' });
  assert.equal(r.data.video.opts.tema, 'clientes que faltan');
  assert.equal(r.data.video.opts.viralPermalink, ganador.permalink);
  assert.deepEqual(aBandeja, { archivo: 'data/videos/x.mp4', titular: r.data.guion.titular, texto: r.data.guion.texto, descripcion: r.data.guion.descripcion, hashtags: ['pilates'], jobId: 55 });
  assert.match(aBandeja.descripcion, /CITAS/, 'el post lleva la descripción de la marca con CITAS');
  assert.equal(r.data.enBandeja, 'x.mp4');
  const msg = formatVideoDelDia(r);
  assert.match(msg, /con el león/);
  assert.match(msg, /@estudio_bri \(6\.5× su normal\): https/);
  assert.match(msg, /SIMULADOS/);
  assert.match(msg, /Va sin voz/);
  assert.match(msg, /Está en \/publicar como x\.mp4/);
});

test('videoDelDia: si la bandeja falla, el video queda y lo avisa', async () => {
  const r = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [] } }),
    escribirGuion: guionSimulado,
    produceVideo: okVideo(),
    enviarABandeja: () => { throw new Error('disco lleno'); }
  });
  assert.equal(r.success, true);
  assert.equal(r.data.enBandeja, null);
  const msg = formatVideoDelDia(r);
  assert.match(msg, /No pude dejarlo en la bandeja de Jarvis: disco lleno/);
  assert.match(msg, /esperando tu ✅/);
});

test('videoDelDia: sin virales o con TikTok apagado sigue con guion base y lo avisa', async () => {
  const sinGanadores = await videoDelDia({ tenantId: 1, bandeja: false }, {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [] } }),
    escribirGuion: guionSimulado,
    produceVideo: okVideo({ voz: 'grabada', formato: 'avatar', aviso: 'algo del video' })
  });
  assert.equal(sinGanadores.success, true);
  assert.equal(sinGanadores.data.viral, null);
  const msg = formatVideoDelDia(sinGanadores);
  assert.match(msg, /Ningún video se salió/);
  assert.match(msg, /con tu avatar/);
  assert.match(msg, /⚠️ algo del video/);
  assert.doesNotMatch(msg, /Va sin voz/);
  assert.doesNotMatch(msg, /Idea tomada/);

  const apagado = await videoDelDia({ tenantId: 1, bandeja: false }, {
    findVirals: async () => ({ success: false, error: 'TikTok está apagado' }),
    escribirGuion: async () => ({ titular: 'T', texto: 'X', aviso: 'plantilla' }),
    produceVideo: okVideo({ formato: 'otro' })
  });
  assert.equal(apagado.success, true);
  assert.deepEqual(apagado.data.avisos, [
    'No hay palabras de búsqueda en el .env (VIDEO_BUSQUEDAS): busqué con las del nicho (agendar citas whatsapp, clientes que no llegan a la cita).',
    'No se buscaron virales: TikTok está apagado',
    'plantilla',
    'El guion no sigue del todo la ficha de Lion: no cierra invitando a comentar CITAS, no habla en primera persona.'
  ]);
  assert.match(formatVideoDelDia(apagado), /Video del día listo/);
});

test('videoDelDia: sin licencia se detiene; si el video falla devuelve el error con el guion', async () => {
  const sinLicencia = await videoDelDia({ tenantId: 2 }, { findVirals: async () => ({ success: false, error: 'El tenant 2 no tiene la licencia SOCIAL' }) });
  assert.equal(sinLicencia.success, false);
  assert.match(sinLicencia.error, /licencia/);

  const falla = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [{ score: 3, explicacion: {} }] } }),
    escribirGuion: guionSimulado,
    produceVideo: async () => ({ success: false, error: 'FFmpeg no está' })
  });
  assert.equal(falla.success, false);
  assert.ok(falla.data.guion.titular);
  assert.match(formatVideoDelDia(falla), /no se pudo armar\. FFmpeg no está/);
  const sinAutor = { success: true, data: { viral: { score: 3 }, guion: { titular: 'T', texto: 'X' }, video: { formato: 'viajes', archivo: 'a', voz: 'grabada' }, avisos: [] } };
  assert.match(formatVideoDelDia(sinAutor), /Idea tomada de un video \(3× su normal\)$/m);
});

test('videoDelDia: el agente de branding marca el guion, elige el dibujo del personaje y arma el texto para publicar', async () => {
  const { agenteBranding } = require('../../services/branding/agenteBranding');
  const { FICHA_BASE } = require('../../services/branding/ficha');
  const r = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [ganador] } }),
    escribirGuion: guionSimulado,
    produceVideo: okVideo(),
    marca: agenteBranding({ ficha: { ...FICHA_BASE, nombre: 'Pacho', visual: { ...FICHA_BASE.visual, carpeta: 'leon-casco' } } })
  });
  assert.equal(r.success, true);
  assert.equal(r.data.guion.personaje, 'Pacho');
  assert.equal(r.data.guion.revision.ok, true);
  assert.equal(r.data.video.opts.personaje, 'leon-casco');
  assert.equal(r.data.avisos.some((a) => /ficha/.test(a)), false);
  const msg = formatVideoDelDia(r);
  assert.match(msg, /Personaje: Pacho \(cumple su ficha ✅\)/);
  assert.match(msg, /Texto para la publicación:\nEl cliente que no llega también cuesta\n\nTu negocio sigue atendiendo, estés donde estés\. — Pacho, el león viajero de Ruta de Viaje Lion\nSíguenos para aprender más y comenta CITAS: te mando los 3 mensajes/);

  const avatar = formatVideoDelDia({ ...r, data: { ...r.data, video: { ...r.data.video, formato: 'avatar' } } });
  assert.doesNotMatch(avatar, /Personaje:/, 'el lunes sale Johan, no el león');
  assert.match(avatar, /Texto para la publicación/);

  const forzado = await videoDelDia({ tenantId: 1, personaje: 'otro' }, {
    findVirals: async () => ({ success: false, error: 'apagado' }),
    escribirGuion: guionSimulado,
    produceVideo: okVideo(),
    marca: { ...agenteBranding({ ficha: FICHA_BASE }), aviso: 'ficha dañada' }
  });
  assert.equal(forzado.data.video.opts.personaje, 'otro');
  assert.ok(forzado.data.avisos.includes('ficha dañada'));
  const revisionFallida = formatVideoDelDia({ ...forzado, data: { ...forzado.data, guion: { ...forzado.data.guion, revision: { ok: false } } } });
  assert.match(revisionFallida, /Personaje: Lion$/m);
});

test('videoDelDia: el titular usa el tipo de gancho que más gana (banco + búsqueda de hoy) y lo dice en el mensaje', async () => {
  const deHoy = [{ validado: true, tipo: 'error_comun', autor: 'a', score: 4, segmento: 'competencia', texto: 'El error' }];
  const delBanco = [{ validado: true, tipo: 'error_comun', autor: 'b', score: 3, segmento: 'cuenta_grande', texto: 'Nunca' }];
  let pedidoGancho;
  const r = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [ganador], ganchos: deHoy } }),
    cargarGanchos: async (t) => { assert.equal(t, 1); return delBanco; },
    escribirGuion: async (viral, { gancho }) => { pedidoGancho = gancho; return guionSimulado(viral, gancho); },
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4'
  });
  assert.equal(pedidoGancho.tipo, 'error_comun');
  assert.equal(pedidoGancho.creadores, 2);
  assert.equal(r.data.guion.titular, 'El error que te hace perder citas');
  assert.match(formatVideoDelDia(r), /Gancho: error común que el que mira comete \(gana en 2 creadores\)/);

  const uno = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: false, error: 'sin red' }),
    cargarGanchos: async () => [deHoy[0]],
    escribirGuion: guionSimulado,
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4'
  });
  assert.match(formatVideoDelDia(uno), /gana en 1 creador\)/);
});

test('ganchosDelBanco: sin base devuelve vacío; con base lee los validados; si la base falla, vacío', async () => {
  const { ganchosDelBanco } = require('../../services/video/videoDelDia');
  const antes = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    assert.deepEqual(await ganchosDelBanco(1, { db: { query: async () => { throw new Error('no debía'); } } }), []);
    process.env.DATABASE_URL = 'postgres://x';
    const filas = await ganchosDelBanco(1, { db: { query: async () => [{ platform: 'youtube', tipo: 'pov', score: '3', texto: 't', views: null, author_followers: null }] } });
    assert.equal(filas[0].tipo, 'pov');
    assert.deepEqual(await ganchosDelBanco(1, { db: { query: async () => { throw new Error('caída'); } } }), []);
  } finally {
    if (antes === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = antes;
  }
});

test('videoDelDia: sigue el embudo (tutorial si no hubo uno en los últimos 3) y lo dice en el mensaje', async () => {
  const { temasRecientes } = require('../../services/video/videoDelDia');
  const lecciones = require('../../services/video/lecciones');
  let temasDe;
  const base = {
    findVirals: async () => ({ success: true, data: { simulado: false, ganadores: [ganador] } }),
    escribirGuion: async (v, o) => guionSimulado(v, o.gancho, o.etapa),
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4',
    cargarGanchos: async () => []
  };
  const r = await videoDelDia({ tenantId: 4 }, { ...base, cargarTemas: async (t) => { temasDe = t; return ['contestar WhatsApp']; } });
  assert.equal(temasDe, 4);
  assert.equal(r.data.etapa, 'atraer');
  assert.equal(r.data.video.opts.tema, lecciones.TEMA_TUTORIAL, 'el video queda anotado como tutorial para la próxima rotación');
  assert.match(formatVideoDelDia(r), /Etapa del embudo: TOFU, atraer: tutorial práctico/);
  const sigue = await videoDelDia({ tenantId: 4 }, { ...base, cargarTemas: async () => [lecciones.TEMA_TUTORIAL] });
  assert.equal(sigue.data.etapa, 'identificar');
  const forzada = await videoDelDia({ tenantId: 4, etapa: 'autoridad' }, { ...base, cargarTemas: async () => [] });
  assert.equal(forzada.data.etapa, 'autoridad');
  assert.doesNotMatch(formatVideoDelDia({ ...forzada, data: { ...forzada.data, etapa: 'otra' } }), /Etapa del embudo/);

  const antes = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  assert.deepEqual(await temasRecientes(4, { db: { query: async () => { throw new Error('no debía llamar'); } } }), []);
  process.env.DATABASE_URL = 'postgres://prueba';
  let sql;
  assert.deepEqual(await temasRecientes(4, { db: { query: async (q, p) => { sql = [q, p]; return [{ tema: 'a' }, { tema: null }]; } } }), ['a', null]);
  assert.match(sql[0], /es_prueba_de IS NULL ORDER BY created_at DESC LIMIT 3/);
  assert.deepEqual(sql[1], [4]);
  assert.deepEqual(await temasRecientes(4, { db: { query: async () => { throw new Error('caída'); } } }), []);
  if (antes === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = antes;
});

test('videoDelDia: por defecto escribe varias versiones y el juez ciego escoge; si ninguna pasa, lo avisa', async () => {
  const r = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { ganadores: [ganador] } }),
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4',
    cargarGanchos: async () => [],
    cargarTemas: async () => ['agenda y citas', 'tutorial práctico']
  });
  assert.equal(r.success, true);
  assert.ok(r.data.guion.juez.total >= 3);
  assert.equal(r.data.video.opts.titular, r.data.guion.titular, 'se anima la ganadora');
  assert.match(formatVideoDelDia(r), /⚖️ Juez ciego \(reglas, sin IA\): ganó la versión/);
  const malo = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { ganadores: [] } }),
    escribirGuion: async () => ({ titular: 'Vivía amarrado', texto: 'Comenta CITAS.', juez: { aprobado: false, puntaje: 40, tabla: [{ motivos: ['el gancho habla en primera persona'] }] } }),
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4',
    cargarGanchos: async () => [],
    cargarTemas: async () => []
  });
  assert.ok(malo.data.avisos.some((a) => /Ningún guion pasó al juez ciego: el gancho habla en primera persona/.test(a)));
  const bajo = await videoDelDia({ tenantId: 1 }, {
    findVirals: async () => ({ success: true, data: { ganadores: [] } }),
    escribirGuion: async () => ({ titular: 'Hola', texto: 'Comenta CITAS.', juez: { aprobado: false, puntaje: 40, tabla: [{ motivos: [] }] } }),
    produceVideo: okVideo(), enviarABandeja: () => 'x.mp4', cargarGanchos: async () => [], cargarTemas: async () => []
  });
  assert.ok(bajo.data.avisos.some((a) => /la mejor sacó 40\/100/.test(a)));
});

test('videoDelDia: con un reel ganador de semilla (ADR-070) no busca virales, repite su gancho y sale como reel de prueba', async () => {
  let buscó = false;
  let aBandeja;
  let anotado;
  let guionPedido;
  const semilla = {
    ganador: { igId: 'ig-1', video: 'tiza-en-visto' },
    viral: { ganadorDe: 'tiza-en-visto', vistas: 129, author: { handle: 'tu reel ganador' }, explicacion: { gancho: '¿Cuántos dejaste en visto?', comoAdaptarlo: 'No lo copies.' } },
    gancho: { tipo: 'pregunta', descripcion: 'pregunta directa', ejemplos: [{ texto: '¿Cuántos dejaste en visto?' }] }
  };
  const r = await videoDelDia({ tenantId: 1 }, {
    cargarSemilla: () => semilla,
    anotarSemilla: (id) => { anotado = id; },
    findVirals: async () => { buscó = true; return { success: true, data: { ganadores: [] } }; },
    cargarGanchos: async () => [{ tipo: 'lista', validado: true }],
    escribirGuion: async (viral, opts) => { guionPedido = { viral, opts }; return guionSimulado(viral, opts.gancho, opts.etapa); },
    produceVideo: okVideo(),
    enviarABandeja: (x) => { aBandeja = x; return 'x.mp4'; }
  });
  assert.equal(r.success, true);
  assert.equal(buscó, false);
  assert.equal(guionPedido.viral, semilla.viral);
  assert.equal(guionPedido.opts.gancho, semilla.gancho);
  assert.equal(aBandeja.prueba, 'MANUAL');
  assert.equal(anotado, 'ig-1');
  assert.ok(!r.data.avisos.some((a) => /busqué con las del nicho/.test(a)), 'con semilla no se busca, así que no avisa de las palabras');
  assert.match(formatVideoDelDia(r), /tu reel de prueba ganador "¿Cuántos dejaste en visto\?" \(129 vistas\)/);

  const falla = await videoDelDia({ tenantId: 1 }, {
    cargarSemilla: () => semilla,
    anotarSemilla: () => { throw new Error('disco lleno'); },
    escribirGuion: guionSimulado,
    produceVideo: okVideo(),
    enviarABandeja: () => 'x.mp4'
  });
  assert.ok(falla.data.avisos.some((a) => /No pude anotar el video nuevo del ganador: disco lleno/.test(a)));
});

test('videoDelDia: sin palabras en el .env busca con las del nicho y lo avisa; con palabras usa las tuyas (ADR-071)', async () => {
  const { BUSQUEDAS_POR_DEFECTO } = require('../../services/video/videoDelDia');
  let pedido;
  const deps = {
    findVirals: async (p) => { pedido = p; return { success: true, data: { simulado: false, ganadores: [] } }; },
    escribirGuion: guionSimulado,
    produceVideo: okVideo({})
  };
  const sin = await videoDelDia({ tenantId: 1, bandeja: false, terms: [], hashtags: [] }, deps);
  assert.deepEqual(pedido.terms, BUSQUEDAS_POR_DEFECTO);
  assert.match(sin.data.avisos[0], /busqué con las del nicho/);
  await videoDelDia({ tenantId: 1, bandeja: false, terms: [], hashtags: ['pilates'] }, deps);
  assert.deepEqual([pedido.terms, pedido.hashtags], [[], ['pilates']], 'con un hashtag no se agregan palabras');
});
