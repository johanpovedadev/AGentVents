const test = require('node:test');
const assert = require('node:assert/strict');
const b = require('../../services/branding/agenteBranding');
const { FICHA_BASE } = require('../../services/branding/ficha');
const { PLANTILLAS, guionSimulado } = require('../../services/video/guion');

test('promptDeMarca: le dice a la IA quién es, cómo habla y qué nunca hace', () => {
  const p = b.promptDeMarca(FICHA_BASE);
  assert.match(p, /^Eres Lion, el león viajero de Ruta de Viaje Lion\./);
  assert.match(p, /Tu negocio sigue atendiendo, estés donde estés/);
  assert.doesNotMatch(p, /Este video le habla/);
  const conAvatar = b.promptDeMarca(FICHA_BASE, FICHA_BASE.avatares[1]);
  assert.match(conAvatar, /Este video le habla solo a: dueño de un negocio que recibe pedidos.*Lo que le ofreces: el bot de pedidos/);
  assert.match(p, /Nunca: prometer resultados; meter afán falso/);
  assert.match(p, /cambia de toma cada 3 segundos/);
  assert.match(p, /Para vender usa, sin exagerar: Prueba social/);
  assert.match(p, /El cliente es el héroe/);
  assert.doesNotMatch(b.promptDeMarca({ ...FICHA_BASE, metodosVenta: undefined }), /Para vender/);
  assert.match(b.promptDeMarca({ ...FICHA_BASE, visual: { carpeta: 'leon' } }), /cada 3 segundos/);
});

test('revisarGuion: todas las plantillas cumplen la ficha', async () => {
  for (const tema of [...Object.keys(PLANTILLAS), 'tema que no existe']) {
    const g = await guionSimulado({ explicacion: { tema } });
    assert.deepEqual(b.revisarGuion(g, FICHA_BASE), { ok: true, problemas: [] }, tema);
  }
});

test('revisarGuion: atrapa promesas, afán falso, miedo, burla, tecnicismos, copias, sin CITAS y sin primera persona', () => {
  const casos = [
    ['Te garantizo más clientes. Escribe CITAS, yo te explico.', /prometer resultados \("garantiz"\)/],
    ['Solo hoy te lo instalo. Escribe CITAS.', /afán falso/],
    ['Te vas a arrepentir si no me escribes. CITAS', /miedo o culpa/],
    ['No seas bruto, yo te ayudo. CITAS', /burlarse/],
    ['Los otros bots son basura, yo no. CITAS', /hablar mal/],
    ['Mi agente usa una API muy buena. CITAS', /hablar técnico/],
    ['Soy como Simba pero yo agendo. CITAS', /copiar personajes/],
    ['Yo vivo en un yate. CITAS', /presumir lujos/],
    ['Parce, yo te ayudo. CITAS', /jerga callejera/]
  ];
  for (const [texto, esperado] of casos) {
    const r = b.revisarGuion({ titular: 'Hola', texto }, FICHA_BASE);
    assert.equal(r.ok, false, texto);
    assert.match(r.problemas.join(' | '), esperado);
  }
  const sinNada = b.revisarGuion({ titular: 'Hola', texto: 'El agente contesta solo.' }, FICHA_BASE);
  assert.deepEqual(sinNada.problemas, ['no cierra invitando a comentar CITAS', 'no habla en primera persona']);
  assert.equal(b.revisarGuion(null, FICHA_BASE).ok, false);
});

test('aplicarMarca: pone personaje, carpeta del dibujo, firma y texto para publicar', async () => {
  const g = await guionSimulado({ explicacion: { tema: 'clientes que faltan' } });
  const m = b.aplicarMarca(g, FICHA_BASE);
  assert.equal(m.personaje, 'Lion');
  assert.equal(m.clienteObjetivo, null);
  assert.equal(b.aplicarMarca(g, FICHA_BASE, FICHA_BASE.avatares[0]).clienteObjetivo, 'citas');
  assert.equal(m.personajeCarpeta, 'leon');
  assert.equal(m.segundosPorToma, 3);
  assert.equal(b.aplicarMarca(g, { ...FICHA_BASE, visual: { carpeta: 'leon' } }).segundosPorToma, 3);
  assert.equal(m.firma, FICHA_BASE.firma);
  assert.equal(m.texto, g.texto);
  assert.equal(m.revision.ok, true);
  assert.equal(m.descripcion, `${g.titular}\n\nTu negocio sigue atendiendo, estés donde estés. — Lion, el león viajero de Ruta de Viaje Lion\n${FICHA_BASE.cta}`);
  assert.equal(b.descripcionPublicacion({}, FICHA_BASE).startsWith('\n'), true);
});

test('agenteBranding: carga la ficha una vez (dada o desde disco) y expone prompt, revisar y aplicar', () => {
  const dada = b.agenteBranding({ ficha: { ...FICHA_BASE, nombre: 'Pacho' } });
  assert.equal(dada.fuente, 'dada');
  assert.match(dada.prompt(), /^Eres Pacho/);
  assert.equal(dada.aplicar({ titular: 'T', texto: 'Yo te ayudo. CITAS' }).personaje, 'Pacho');
  assert.equal(dada.revisar({ titular: 'T', texto: 'nada' }).ok, false);

  const base = b.agenteBranding({ env: { BRANDING_FICHA: '/no/existe.json' } });
  assert.equal(base.fuente, 'base');
  assert.equal(base.aviso, null);
  assert.equal(base.ficha.nombre, 'Lion');
});

test('formatFicha: la ficha se lee completa en texto (y sin las partes opcionales)', () => {
  const t = b.formatFicha(FICHA_BASE);
  assert.match(t, /^🦁 Lion, el león viajero de Ruta de Viaje Lion/);
  assert.match(t, /Nunca:\n {2}• prometer resultados: /);
  assert.match(t, /Ritmo: cambia de toma cada 3 segundos/);
  assert.match(t, /Voz: es-US-Chirp3-HD-Orus/);
  assert.match(t, /Métodos de venta:\n {2}• Prueba social \(Cialdini, Influence, evidencia fuerte\)/);
  assert.match(b.formatFicha({ ...FICHA_BASE, visual: { carpeta: 'leon', descripcion: 'x' } }), /cada 3 segundos/);
  assert.match(t, /Series:\n {2}• Lion de viaje/);
  assert.match(t, /A quién le vende:\n {2}• citas: dueña o dueño de un estudio de pilates/);
  const minima = b.formatFicha({ ...FICHA_BASE, conexion: undefined, series: undefined, avatares: undefined, vozTTS: undefined, metodosVenta: undefined });
  assert.doesNotMatch(minima, /Series:|Cómo conecta|A quién le vende|Voz:|Métodos de venta/);
});

test('avatarDelDia: cada día le habla a un cliente según la rotación (hora de Bogotá)', () => {
  // 2026-12-21 es lunes; a las 02:00 UTC en Bogotá todavía es domingo 20.
  assert.equal(b.avatarDelDia(FICHA_BASE, new Date('2026-12-21T15:00:00Z')).id, 'citas');
  assert.equal(b.avatarDelDia(FICHA_BASE, new Date('2026-12-21T02:00:00Z')).id, 'turismo');
  assert.equal(b.avatarDelDia(FICHA_BASE, new Date('2026-12-23T15:00:00Z')).id, 'pedidos');
  assert.ok(!FICHA_BASE.rotacion.includes('automatizaciones'), 'las automatizaciones se ofrecen a quien ya compró');
  assert.equal(b.avatarDelDia({ ...FICHA_BASE, rotacion: undefined }).id, 'citas');
  assert.equal(b.avatarDelDia({ ...FICHA_BASE, avatares: [] }), null);
  assert.equal(b.avatarDelDia({ ...FICHA_BASE, avatares: undefined }), null);

  const marca = b.agenteBranding({ ficha: FICHA_BASE, date: new Date('2026-12-23T15:00:00Z') });
  assert.equal(marca.avatar.id, 'pedidos');
  assert.match(marca.prompt(), /pedidos por WhatsApp/);
  assert.equal(marca.aplicar({ titular: 'T', texto: 'Yo te ayudo. CITAS' }).clienteObjetivo, 'pedidos');
});
