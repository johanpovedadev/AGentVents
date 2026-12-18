const test = require('node:test');
const assert = require('node:assert/strict');
const b = require('../../services/branding/agenteBranding');
const { FICHA_BASE } = require('../../services/branding/ficha');
const { PLANTILLAS, guionSimulado } = require('../../services/video/guion');

test('promptDeMarca: le dice a la IA quién es, cómo habla y qué nunca hace', () => {
  const p = b.promptDeMarca(FICHA_BASE);
  assert.match(p, /^Eres Rugi, el león de Lion\./);
  assert.match(p, /Que ningún cliente se quede esperando/);
  assert.match(p, /Nunca: prometer resultados; meter afán falso/);
  assert.match(p, /cambia de toma cada 3 segundos/);
  assert.match(b.promptDeMarca({ ...FICHA_BASE, visual: { carpeta: 'leon' } }), /cada 3 segundos/);
});

test('revisarGuion: todas las plantillas cumplen la ficha', async () => {
  for (const tema of [...Object.keys(PLANTILLAS), 'tema que no existe']) {
    const g = await guionSimulado({ explicacion: { tema } });
    assert.deepEqual(b.revisarGuion(g, FICHA_BASE), { ok: true, problemas: [] }, tema);
  }
});

test('revisarGuion: atrapa promesas, afán falso, miedo, burla, tecnicismos, copias, sin GUÍA y sin primera persona', () => {
  const casos = [
    ['Te garantizo más clientes. Escribe GUÍA, yo te explico.', /prometer resultados \("garantiz"\)/],
    ['Solo hoy te lo instalo. Escribe GUÍA.', /afán falso/],
    ['Te vas a arrepentir si no me escribes. GUÍA', /miedo o culpa/],
    ['No seas bruto, yo te ayudo. GUÍA', /burlarse/],
    ['Los otros bots son basura, yo no. GUÍA', /hablar mal/],
    ['Mi agente usa una API muy buena. GUÍA', /hablar técnico/],
    ['Soy como Simba pero yo agendo. GUÍA', /copiar personajes/]
  ];
  for (const [texto, esperado] of casos) {
    const r = b.revisarGuion({ titular: 'Hola', texto }, FICHA_BASE);
    assert.equal(r.ok, false, texto);
    assert.match(r.problemas.join(' | '), esperado);
  }
  const sinNada = b.revisarGuion({ titular: 'Hola', texto: 'El agente contesta solo.' }, FICHA_BASE);
  assert.deepEqual(sinNada.problemas, ['no cierra invitando a escribir GUÍA', 'no habla en primera persona']);
  assert.equal(b.revisarGuion(null, FICHA_BASE).ok, false);
});

test('aplicarMarca: pone personaje, carpeta del dibujo, firma y texto para publicar', async () => {
  const g = await guionSimulado({ explicacion: { tema: 'clientes que faltan' } });
  const m = b.aplicarMarca(g, FICHA_BASE);
  assert.equal(m.personaje, 'Rugi');
  assert.equal(m.personajeCarpeta, 'leon');
  assert.equal(m.segundosPorToma, 3);
  assert.equal(b.aplicarMarca(g, { ...FICHA_BASE, visual: { carpeta: 'leon' } }).segundosPorToma, 3);
  assert.equal(m.firma, FICHA_BASE.firma);
  assert.equal(m.texto, g.texto);
  assert.equal(m.revision.ok, true);
  assert.equal(m.descripcion, `${g.titular}\n\nQue ningún cliente se quede esperando. — Rugi, el león de Lion\n${FICHA_BASE.cta}`);
  assert.equal(b.descripcionPublicacion({}, FICHA_BASE).startsWith('\n'), true);
});

test('agenteBranding: carga la ficha una vez (dada o desde disco) y expone prompt, revisar y aplicar', () => {
  const dada = b.agenteBranding({ ficha: { ...FICHA_BASE, nombre: 'Pacho' } });
  assert.equal(dada.fuente, 'dada');
  assert.match(dada.prompt(), /^Eres Pacho/);
  assert.equal(dada.aplicar({ titular: 'T', texto: 'Yo te ayudo. GUÍA' }).personaje, 'Pacho');
  assert.equal(dada.revisar({ titular: 'T', texto: 'nada' }).ok, false);

  const base = b.agenteBranding({ env: { BRANDING_FICHA: '/no/existe.json' } });
  assert.equal(base.fuente, 'base');
  assert.equal(base.aviso, null);
  assert.equal(base.ficha.nombre, 'Rugi');
});

test('formatFicha: la ficha se lee completa en texto (y sin las partes opcionales)', () => {
  const t = b.formatFicha(FICHA_BASE);
  assert.match(t, /^🦁 Rugi, el león de Lion/);
  assert.match(t, /Nunca:\n {2}• prometer resultados: /);
  assert.match(t, /Ritmo: cambia de toma cada 3 segundos/);
  assert.match(b.formatFicha({ ...FICHA_BASE, visual: { carpeta: 'leon', descripcion: 'x' } }), /cada 3 segundos/);
  assert.match(t, /Series:\n {2}• El cliente que se fue/);
  assert.match(t, /Nombres para escoger: Rugi, Pacho, El León de Lion/);
  const minima = b.formatFicha({ ...FICHA_BASE, conexion: undefined, series: undefined, nombreOpciones: undefined });
  assert.doesNotMatch(minima, /Series:|Nombres para escoger|Cómo conecta/);
});
