const test = require('node:test');
const assert = require('node:assert/strict');
const o = require('../../services/oficina/oficina');
const { main, depsReales } = require('../../scripts/oficina');

const LLENO = {
  DATABASE_URL: 'postgres://secreto', LION_PLATFORM_BASE_URL: 'http://lion', LION_EMAIL: 'a@b', LION_PASSWORD: 'clave-secreta',
  VIDEO_VOZ: 'google', GOOGLE_TTS_API_KEY: 'k-secreta', ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'g',
  YOUTUBE_API_KEY: 'y', IG_BUSINESS_ACCOUNT_ID: '1', IG_ACCESS_TOKEN: 't', TIKTOK_SOURCE: 'apify', TIKTOK_APIFY_APROBADO: '1', APIFY_TOKEN: 'ap',
  TIKTOK_REFRESH_TOKEN: 'rt', TIKTOK_CLIENT_KEY: 'ck', TIKTOK_CLIENT_SECRET: 'cs', TIKTOK_PROPIO: 'api',
  PUBLIC_MEDIA_BASE_URL: 'https://media', BRANDING_FICHA: 'ficha.json'
};

test('tablero: los 9 agentes, solo el clon descartado; con todo puesto los 8 quedan listos y nunca muestra valores', () => {
  const e = o.estadoOficina({ env: LLENO });
  assert.equal(e.length, 9);
  assert.deepEqual(e.map((a) => a.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(e.filter((a) => a.estado === 'descartado').map((a) => a.id), ['clon']);
  assert.ok(e.filter((a) => a.estado !== 'descartado').every((a) => a.estado === 'listo'));
  const t = o.formatEstado(e);
  assert.match(t, /8 de 8 agentes listos/);
  assert.match(t, /Jefe \(Lion\): revisa con reglas fijas/);
  assert.match(t, /Analista: mide Instagram y TikTok/);
  assert.match(t, /busca en YouTube Shorts, Instagram, TikTok \(Apify, de pago\)/);
  assert.match(t, /reparte a tiktok, instagram, facebook/);
  assert.match(t, /con tu ficha propia/);
  assert.match(t, /con IA \(Gemini\)/);
  for (const v of ['postgres://secreto', 'clave-secreta', 'k-secreta']) assert.ok(!t.includes(v), 'nunca muestra el valor de una llave');
});

test('tablero vacío: dice en palabras qué le falta a cada uno', () => {
  const t = o.formatEstado(o.estadoOficina({ env: {} }));
  assert.match(t, /4 de 8 agentes listos/);
  assert.match(t, /faltan DATABASE_URL, LION_PLATFORM_BASE_URL/);
  assert.match(t, /sale sin voz/);
  assert.match(t, /no tiene de dónde buscar/);
  assert.match(t, /TikTok sin conectar.*falta PUBLIC_MEDIA_BASE_URL/);
  assert.match(t, /con plantillas, sin gastar IA/);
  assert.match(t, /con la ficha base de Lion/);
  assert.match(t, /✅ 8\. Jefe \(Lion\)/);
  assert.match(t, /🚫 9\. Clonación de cara/);
});

test('tablero: casos intermedios de voz, analista sin TikTok e Instagram por token de página', () => {
  const base = { DATABASE_URL: 'x', LION_PLATFORM_BASE_URL: 'x', LION_EMAIL: 'x', LION_PASSWORD: 'x' };
  const por = (env, id) => o.estadoOficina({ env }).find((a) => a.id === id);
  assert.match(por(base, 'analista').motivo, /TikTok apagado/);
  assert.equal(por({ VIDEO_VOZ: 'google' }, 'editor').estado, 'falta algo');
  assert.equal(por({ VIDEO_VOZ: 'GRABADA' }, 'editor').motivo, 'con voz grabada');
  assert.equal(por({ VIDEO_VOZ: 'google', GOOGLE_TTS_API_KEY: '  ' , ALLOW_REAL_AI: '1' }, 'editor').estado, 'falta algo', 'una llave en blanco no cuenta');
  assert.match(por({ IG_BUSINESS_ACCOUNT_ID: '1', FB_PAGE_ACCESS_TOKEN: 't' }, 'investigador').motivo, /busca en Instagram/);
  assert.match(por({ ALLOW_REAL_AI: '1' }, 'guionista').motivo, /plantillas/, 'sin llave de Gemini no gasta');
});

test('plan: lunes estudio + video, los demás días solo video; el analista no se repite (hora de Bogotá)', () => {
  assert.deepEqual(o.plan(new Date('2026-12-21T14:00:00Z')), ['estudio', 'video'], 'lunes');
  assert.deepEqual(o.plan(new Date('2026-12-22T03:00:00Z')), ['estudio', 'video'], 'martes 3 a. m. UTC sigue siendo lunes en Bogotá');
  assert.deepEqual(o.plan(new Date('2026-12-20T14:00:00Z')), ['video'], 'domingo: el analista ya corre el lunes 7:30 en su propia tarea');
  assert.deepEqual(o.plan(new Date('2026-12-23T14:00:00Z')), ['video']);
  assert.deepEqual(o.plan(new Date('2026-12-23T14:00:00Z'), 'analista'), ['analista']);
  assert.throws(() => o.plan(new Date(), 'jefe'), /--solo acepta estudio, video, analista/);
  assert.equal(o.diaBogota(new Date('2026-12-21T04:59:00Z')), 0, '11:59 p. m. del domingo en Bogotá');
});

function deps(over = {}) {
  const llamadas = [];
  const hacer = (t, r) => async (q) => { llamadas.push([t, q.tenantId]); return r; };
  return {
    llamadas,
    estudio: hacer('estudio', { success: true }),
    video: hacer('video', { success: true }),
    analista: hacer('analista', { success: true }),
    formatEstudio: () => 'estudio listo',
    formatVideo: () => 'video en la bandeja',
    formatAnalista: () => 'analista listo',
    ...over
  };
}

test('jornada: corre en orden lo que toca y arma un solo resumen', async () => {
  const d = deps();
  const r = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-21T14:00:00Z') }, d);
  assert.equal(r.success, true);
  assert.deepEqual(d.llamadas, [['estudio', 1], ['video', 1]]);
  const t = o.formatJornada(r);
  assert.match(t, /Jornada del lunes: 2 de 2 tareas salieron bien\. Nada se publicó sin tu ✅/);
  assert.match(t, /✅ Estudio de virales\nestudio listo/);
  assert.match(t, /✅ Video del día\nvideo en la bandeja/);
});

test('jornada: si uno falla o explota, sigue con los demás y dice cuál', async () => {
  const d = deps({
    video: async () => { throw new Error('FFmpeg no está instalado'); },
    formatAnalista: undefined,
    analista: async () => ({ success: false, error: 'sin licencia SOCIAL' })
  });
  const r = await o.jornada({ tenantId: 2, fecha: new Date('2026-12-21T14:00:00Z') }, { ...d, estudio: d.analista, formatEstudio: undefined });
  assert.equal(r.success, false);
  const t = o.formatJornada(r);
  assert.match(t, /0 de 2 tareas salieron bien/);
  assert.match(t, /❌ Video del día\nError: FFmpeg no está instalado/);
  assert.match(t, /❌ Estudio de virales\nsin licencia SOCIAL/);
  assert.equal(o.videoDeLaJornada(r), null, 'sin video no se manda nada');
  const uno = await o.jornada({ tenantId: 2, solo: 'estudio' }, deps({ now: () => new Date('2026-12-23T14:00:00Z'), estudio: async () => null, formatEstudio: undefined }));
  assert.match(o.formatJornada(uno), /1 tarea salió bien|0 de 1 tarea salió bien/);
  assert.equal(uno.data.dia, 'miércoles');
});

test('jornada: sin tenant o con --solo inválido no corre nada', async () => {
  assert.equal(o.formatJornada(await o.jornada({}, deps())), '🏢 Jornada de la oficina: Falta el tenant.');
  const malo = await o.jornada({ tenantId: 1, solo: 'publicar' }, deps());
  assert.match(o.formatJornada(malo), /--solo acepta/);
  const r = await o.jornada({ tenantId: 1 }, deps());
  assert.ok(r.data.tareas.includes('video'), 'sin fecha usa hoy');
});

test('opcionesVideo: lee las mismas variables que pnpm video-del-dia', () => {
  const op = o.opcionesVideo({ VIDEO_BUSQUEDAS: 'agendar citas, pilates', VIDEO_HASHTAGS: 'citas', VIDEO_VOZ: 'google' });
  assert.deepEqual(op.terms, ['agendar citas', 'pilates']);
  assert.deepEqual(op.hashtags, ['citas']);
  assert.equal(op.voz, 'google');
  assert.equal(op.carpeta, 'data/archivo/viajes');
  assert.equal(o.opcionesVideo({}).voz, 'simulada');
});

test('script: --estado muestra el tablero; la jornada usa el tenant del .env y --solo', async () => {
  const e = await main(['--estado'], { env: {} });
  assert.equal(e.ok, true);
  assert.match(e.texto, /🏢 Oficina de contenido/);
  const d = deps();
  const r = await main(['--solo', 'analista'], { env: { SOCIAL_TENANT_ID: '9' }, deps: d, tenantPropio: async ({ env }) => ({ success: true, id: env.SOCIAL_TENANT_ID }) });
  assert.equal(r.ok, true);
  assert.deepEqual(d.llamadas, [['analista', '9']]);
  const porDefecto = deps();
  await main(['--solo', 'analista'], { env: {}, deps: porDefecto, tenantPropio: async () => ({ success: true, id: '4' }) });
  assert.deepEqual(porDefecto.llamadas, [['analista', '4']], 'sin --tenant va tu negocio Lion, nunca el 1 (Mundo Helados)');
  const sinLion = await main(['--solo', 'analista'], { env: {}, deps: deps(), tenantPropio: async () => ({ success: false, error: 'sin red' }) });
  assert.deepEqual([sinLion.ok, sinLion.texto], [false, '🏢 Jornada de la oficina: sin red']);
  const sinValor = await main(['--tenant', '3', '--solo'], { env: {}, deps: deps(), tenantPropio: async () => ({ success: false, error: 'x' }) });
  assert.match(sinValor.texto, /Jornada del/);
  const conCrm = await main(['--solo', 'analista'], { env: {}, deps: deps({ lecciones: async () => ({ success: true, data: { postId: 31, creado: true, medicionNueva: true } }) }), tenantPropio: async () => ({ success: true, id: '4' }) });
  assert.match(conCrm.texto, /Jornada del[\s\S]*\n📒 El primer video quedó en el registro de videos del CRM/);
  const crmCaido = await main(['--solo', 'analista'], { env: {}, deps: deps({ lecciones: async () => ({ success: false, error: 'No pude dejar el primer video en el CRM: 401' }) }), tenantPropio: async () => ({ success: true, id: '4' }) });
  assert.equal(crmCaido.ok, true, 'si el CRM falla la jornada sigue bien');
  assert.match(crmCaido.texto, /⚠️ No pude dejar el primer video en el CRM: 401$/);
  const real = depsReales({});
  assert.deepEqual(Object.keys(real).sort(), ['analista', 'estudio', 'formatAnalista', 'formatEstudio', 'formatVideo', 'lecciones', 'subir', 'video']);
});

test('videoDeLaJornada: archivo sin pie, nota con el titular para Johan y la descripción aparte', async () => {
  const video = { success: true, data: { guion: { titular: '¿Cuántas citas pierdes?' }, video: { archivo: '/srv/v.mp4' } } };
  const r = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => video }));
  const v = o.videoDeLaJornada(r);
  assert.equal(v.archivo, '/srv/v.mp4');
  assert.equal(v.caption, '', 'el video va sin pie');
  assert.match(v.nota, /Video del día con Lion: ¿Cuántas citas pierdes\?\nSi te gusta, súbelo como borrador/);
  assert.equal(v.texto, '', 'sin descripción no hay texto para pegar');
  const sinTitular = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => ({ success: true, data: { video: { archivo: 'a.mp4' } } }) }));
  assert.match(o.videoDeLaJornada(sinTitular).nota, /^🎬 Video del día con Lion\n/);
  const sinArchivo = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => ({ success: true, data: {} }) }));
  assert.equal(o.videoDeLaJornada(sinArchivo), null);
  assert.equal(o.videoDeLaJornada({ success: false, error: 'x' }), null);
});

test('avisar: resumen con la nota, luego el video sin pie y luego la descripción sola; si el video falla, el texto llega igual', async () => {
  const { avisar } = require('../../scripts/oficina');
  const orden = [];
  const broadcast = async (t) => orden.push(['aviso', t]);
  const sendVideo = async (v) => { orden.push(['video', v]); return { success: true }; };
  const enviarTexto = async (t) => { orden.push(['texto', t]); return { success: true }; };
  await avisar({ texto: 'resumen', video: { archivo: '/srv/v.mp4', caption: '', nota: '🎬 Video del día', texto: 'Lion te cuenta.\n#citas' } }, { broadcast, sendVideo, enviarTexto });
  assert.deepEqual(orden, [['aviso', 'resumen\n\n🎬 Video del día'], ['video', { archivo: '/srv/v.mp4', caption: '' }], ['texto', 'Lion te cuenta.\n#citas']]);
  orden.length = 0;
  await avisar({ texto: 'r2', video: { archivo: '/srv/v.mp4', texto: 'Desc' } }, { broadcast, sendVideo: async () => ({ success: false, error: 'muy grande' }), enviarTexto });
  assert.match(orden[1][1], /quedó en el servidor \(\/srv\/v\.mp4\) pero no llegó a Telegram: muy grande/);
  assert.deepEqual(orden[2], ['texto', 'Desc'], 'la descripción no se pierde');
  orden.length = 0;
  await avisar({ texto: 'r3', video: null }, { broadcast, sendVideo: async () => { throw new Error('no debía'); }, enviarTexto });
  assert.deepEqual(orden, [['aviso', 'r3']]);
});

test('jornada: con Lion aprobado sube sola como borrador; devuelto o sin revisor, no sube', async () => {
  const video = { success: true, data: { guion: { titular: 'Citas', descripcion: 'Lion te cuenta.\nEscribe GUÍA' }, video: { archivo: '/srv/v.mp4', voz: 'google' } } };
  const subidas = [];
  const subir = async (r) => { subidas.push(r); return { success: true, data: { subidas: [{ red: 'tiktok', ok: true, id: 'p1' }, { red: 'youtube', ok: true, id: 'y1' }], avisos: [] } }; };
  const aprobado = { veredicto: 'aprobado', motivos: [], notas: [] };
  const r = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => ({ ...video, revisionLion: aprobado }), subir }));
  assert.equal(subidas.length, 1);
  const t = o.formatJornada(r);
  assert.match(t, /📤 Quedó como borrador en tu TikTok\./);
  assert.match(t, /📤 Quedó como Short privado en YouTube\./);
  const v = o.videoDeLaJornada(r);
  assert.match(v.nota, /Ya quedó como borrador en tu TikTok y como Short privado en YouTube\. Ábrelo en la app/);
  assert.equal(v.texto, 'Lion te cuenta.\nEscribe GUÍA', 'la descripción va sola para pegar (TikTok no deja ponerla por la API)');
  assert.doesNotMatch(v.texto, /🎬|Ya quedó/, 'sin notas para Johan en el texto para pegar');

  const devuelto = { veredicto: 'devuelto', motivos: ['dura muy poco'], notas: [] };
  await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => ({ ...video, revisionLion: devuelto }), subir }));
  await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => video, subir }));
  assert.equal(subidas.length, 1, 'si Lion lo devuelve o nadie lo revisó, no se sube');

  const explota = await o.jornada({ tenantId: 1, fecha: new Date('2026-12-23T14:00:00Z') }, deps({ video: async () => ({ ...video, revisionLion: aprobado }), subir: async () => { throw new Error('se cayó internet'); } }));
  assert.equal(explota.success, true, 'una subida que falla no tumba la jornada');
  assert.match(o.formatJornada(explota), /⚠️ se cayó internet/);
  assert.match(o.videoDeLaJornada(explota).nota, /Si te gusta, súbelo como borrador/);
});

test('jornada: lo que Lion devolvió no cuenta como bien hecho', () => {
  const t = o.formatJornada({ data: { dia: 'lunes', pasos: [
    { tarea: 'estudio', ok: true, texto: 'x', revision: { veredicto: 'devuelto', motivos: ['solo hay 0 virales'], notas: [] } },
    { tarea: 'video', ok: true, texto: 'y', revision: { veredicto: 'aprobado', motivos: [], notas: [] } }
  ] } });
  assert.match(t, /1 de 2 tareas salieron bien/);
  assert.match(t, /🟡 Estudio de virales/);
});

test('el estudio del lunes usa las búsquedas del nicho si el .env no trae ninguna', async () => {
  const { buscarParaEstudio } = require('../../scripts/oficina');
  let args;
  const banco = async (a) => { args = a; return { ok: true, avisos: ['a'] }; };
  assert.deepEqual(await buscarParaEstudio({}, banco)({ tenantId: 7 }), { avisos: ['a'] });
  assert.ok(args.includes('--buscar') && args.includes('15') && args.includes('7'));
  await buscarParaEstudio({ VIRALES_BUSCAR: 'uñas' }, banco)({ tenantId: 7 });
  assert.equal(args.includes('--buscar'), false, 'manda la del .env');
  assert.deepEqual(await buscarParaEstudio({}, async () => ({ ok: false, texto: 'sin licencia' }))({ tenantId: 7 }), { avisos: ['sin licencia'] });
});
