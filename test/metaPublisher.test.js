const test = require('node:test');
const assert = require('node:assert/strict');

const MODULE_PATH = require.resolve('../services/metaPublisher');

/** Recarga el módulo para que cada test controle sus propias variables de entorno. */
function freshPublisher() {
  delete require.cache[MODULE_PATH];
  return require('../services/metaPublisher');
}

function withEnv(vars, fn) {
  const previous = {};
  for (const key of Object.keys(vars)) previous[key] = process.env[key];
  Object.assign(process.env, vars);
  return Promise.resolve(fn()).finally(() => {
    for (const key of Object.keys(vars)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

test('publishToFacebook publica texto y enlace en la Página configurada', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token-fb' },
  async () => {
    const publisher = freshPublisher();
    let calledUrl;
    let calledBody;
    global.fetch = async (url, options) => {
      calledUrl = url;
      calledBody = options.body;
      return { ok: true, status: 200, json: async () => ({ id: '111_222' }) };
    };
    const result = await publisher.publishToFacebook({ texto: 'Automatiza tu WhatsApp', enlace: 'https://lioncore.co' });
    assert.equal(calledUrl, 'https://graph.facebook.com/v21.0/111/feed');
    assert.equal(calledBody.get('message'), 'Automatiza tu WhatsApp');
    assert.equal(calledBody.get('link'), 'https://lioncore.co');
    assert.equal(calledBody.get('access_token'), 'token-fb');
    assert.deepEqual(result, { success: true, data: { id: '111_222' } });
  }
));

test('publishToFacebook exige texto', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token-fb' },
  async () => {
    const publisher = freshPublisher();
    const result = await publisher.publishToFacebook({});
    assert.equal(result.success, false);
    assert.match(result.error, /Se requiere texto/);
  }
));

test('publishToFacebook reporta un error de configuración cuando falta el token', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: '' },
  async () => {
    const publisher = freshPublisher();
    const result = await publisher.publishToFacebook({ texto: 'hola' });
    assert.equal(result.success, false);
    assert.match(result.error, /FB_PAGE_ACCESS_TOKEN/);
  }
));

test('publishToFacebook reporta un error de la Graph API', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token-fb' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'token inválido' } }) });
    const result = await publisher.publishToFacebook({ texto: 'hola' });
    assert.equal(result.success, false);
    assert.match(result.error, /token inválido/);
  }
));

test('publishToInstagram crea el contenedor y luego lo publica', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    const calls = [];
    global.fetch = async (url, options) => {
      calls.push({ url, body: options.body });
      if (url.endsWith('/media')) return { ok: true, status: 200, json: async () => ({ id: 'container-1' }) };
      return { ok: true, status: 200, json: async () => ({ id: 'post-1' }) };
    };
    const result = await publisher.publishToInstagram({ imagenUrl: 'https://cdn.example.com/foto.jpg', texto: 'Demo del bot' });

    assert.equal(calls[0].url, 'https://graph.facebook.com/v21.0/999/media');
    assert.equal(calls[0].body.get('image_url'), 'https://cdn.example.com/foto.jpg');
    assert.equal(calls[1].url, 'https://graph.facebook.com/v21.0/999/media_publish');
    assert.equal(calls[1].body.get('creation_id'), 'container-1');
    assert.deepEqual(result, { success: true, data: { id: 'post-1' } });
  }
));

test('publishToInstagram exige imagenUrl', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    const result = await publisher.publishToInstagram({ texto: 'sin imagen' });
    assert.equal(result.success, false);
    assert.match(result.error, /imagenUrl/);
  }
));

test('publishToInstagram reporta un fallo al crear el contenedor sin llamar a media_publish', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    let calls = 0;
    global.fetch = async () => {
      calls += 1;
      return { ok: false, status: 400, json: async () => ({ error: { message: 'imagen no accesible' } }) };
    };
    const result = await publisher.publishToInstagram({ imagenUrl: 'https://cdn.example.com/foto.jpg' });
    assert.equal(result.success, false);
    assert.match(result.error, /imagen no accesible/);
    assert.equal(calls, 1);
  }
));

test('publishToInstagram reporta un fallo al publicar el contenedor ya creado', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async (url) => {
      if (url.endsWith('/media')) return { ok: true, status: 200, json: async () => ({ id: 'container-1' }) };
      return { ok: false, status: 500, json: async () => ({ error: { message: 'medio no disponible' } }) };
    };
    const result = await publisher.publishToInstagram({ imagenUrl: 'https://cdn.example.com/a.jpg' });
    assert.equal(result.success, false);
    assert.match(result.error, /medio no disponible/);
  }
));

test('publishToFacebook y publishToInstagram reportan errores de red', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token', IG_BUSINESS_ACCOUNT_ID: '999' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async () => { throw new Error('ECONNRESET'); };
    assert.match((await publisher.publishToFacebook({ texto: 'hola' })).error, /ECONNRESET/);
    assert.match((await publisher.publishToInstagram({ imagenUrl: 'https://cdn.example.com/a.jpg' })).error, /ECONNRESET/);
  }
));

test('publishInstagramCarousel sube cada imagen como contenedor hijo y publica el carrusel', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    const calls = [];
    let childCounter = 0;
    global.fetch = async (url, options) => {
      calls.push({ url, body: options.body });
      if (url.endsWith('/media') && options.body.get('is_carousel_item') === 'true') {
        childCounter += 1;
        return { ok: true, status: 200, json: async () => ({ id: `child-${childCounter}` }) };
      }
      if (url.endsWith('/media')) return { ok: true, status: 200, json: async () => ({ id: 'carousel-container' }) };
      return { ok: true, status: 200, json: async () => ({ id: 'post-1' }) };
    };

    const result = await publisher.publishInstagramCarousel({
      imagenes: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg', 'https://cdn.example.com/3.jpg'],
      texto: 'Automatiza tu WhatsApp'
    });

    assert.deepEqual(result, { success: true, data: { id: 'post-1' } });
    const childCalls = calls.filter((c) => c.body.get('is_carousel_item') === 'true');
    assert.equal(childCalls.length, 3);
    assert.equal(childCalls[0].body.get('image_url'), 'https://cdn.example.com/1.jpg');

    const parentCall = calls.find((c) => c.url.endsWith('/media') && c.body.get('media_type') === 'CAROUSEL');
    assert.equal(parentCall.body.get('children'), 'child-1,child-2,child-3');
    assert.equal(parentCall.body.get('caption'), 'Automatiza tu WhatsApp');

    const publishCall = calls.find((c) => c.url.endsWith('/media_publish'));
    assert.equal(publishCall.body.get('creation_id'), 'carousel-container');
  }
));

test('publishInstagramCarousel exige entre 2 y 10 imágenes', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    assert.match((await publisher.publishInstagramCarousel({ imagenes: [] })).error, /entre 2 y 10/);
    assert.match((await publisher.publishInstagramCarousel({ imagenes: ['https://cdn.example.com/1.jpg'] })).error, /entre 2 y 10/);
    const once = Array.from({ length: 11 }, (_, i) => `https://cdn.example.com/${i}.jpg`);
    assert.match((await publisher.publishInstagramCarousel({ imagenes: once })).error, /entre 2 y 10/);
  }
));

test('publishInstagramCarousel se detiene si falla un contenedor hijo, sin crear el carrusel', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    const calls = [];
    global.fetch = async (url, options) => {
      calls.push(url);
      if (calls.length === 1) return { ok: true, status: 200, json: async () => ({ id: 'child-1' }) };
      return { ok: false, status: 400, json: async () => ({ error: { message: 'imagen inválida' } }) };
    };
    const result = await publisher.publishInstagramCarousel({ imagenes: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'] });
    assert.equal(result.success, false);
    assert.match(result.error, /imagen inválida/);
    assert.equal(calls.length, 2, 'no debe intentar crear el contenedor padre tras el fallo');
  }
));

test('publishInstagramCarousel reporta un fallo al crear el contenedor padre', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token-ig' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async (url, options) => {
      if (options.body.get('is_carousel_item') === 'true') return { ok: true, status: 200, json: async () => ({ id: 'child-1' }) };
      return { ok: false, status: 500, json: async () => ({ error: { message: 'carrusel no disponible' } }) };
    };
    const result = await publisher.publishInstagramCarousel({ imagenes: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'] });
    assert.equal(result.success, false);
    assert.match(result.error, /carrusel no disponible/);
  }
));

test("publish enruta instagram con datos.imagenes a publishInstagramCarousel", () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '999', FB_PAGE_ACCESS_TOKEN: 'token' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ id: 'ok' }) });
    const result = await publisher.publish('instagram', { imagenes: ['https://cdn.example.com/1.jpg', 'https://cdn.example.com/2.jpg'] });
    assert.equal(result.success, true);
  }
));

test('publish enruta a Facebook o Instagram según el canal', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token', IG_BUSINESS_ACCOUNT_ID: '999' },
  async () => {
    const publisher = freshPublisher();
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ id: 'ok' }) });
    assert.equal((await publisher.publish('facebook', { texto: 'hola' })).success, true);
    assert.equal((await publisher.publish('instagram', { imagenUrl: 'https://cdn.example.com/a.jpg' })).success, true);
  }
));

test('publish rechaza un canal no soportado', async () => {
  const publisher = freshPublisher();
  const result = await publisher.publish('tiktok', {});
  assert.equal(result.success, false);
  assert.match(result.error, /Canal no soportado/);
});

test('publishFacebookCarousel sube las fotos sin publicar y las junta en una sola publicación', () => withEnv(
  { FB_PAGE_ID: '111', FB_PAGE_ACCESS_TOKEN: 'token-fb' },
  async () => {
    const publisher = freshPublisher();
    const llamadas = [];
    global.fetch = async (url, options) => {
      llamadas.push([url, options.body]);
      return { ok: true, status: 200, json: async () => ({ id: url.endsWith('/feed') ? '111_9' : `f${llamadas.length}` }) };
    };
    const r = await publisher.publishFacebookCarousel({ imagenes: ['https://x/1.jpg', 'https://x/2.jpg'], texto: 'Hola' });
    assert.deepEqual(r, { success: true, data: { id: '111_9' } });
    assert.equal(llamadas[0][1].get('published'), 'false');
    assert.equal(llamadas[2][1].get('attached_media[1]'), '{"media_fbid":"f2"}');
    assert.equal(llamadas[2][1].get('message'), 'Hola');
    assert.match((await publisher.publishFacebookCarousel({ imagenes: ['https://x/1.jpg'] })).error, /entre 2 y 10/);
    global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'mala foto' } }) });
    assert.match((await publisher.publishFacebookCarousel({ imagenes: ['a', 'b'] })).error, /crear foto del carrusel.*mala foto/);
    global.fetch = async (url) => (url.endsWith('/feed') ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ id: 'f' }) });
    assert.match((await publisher.publishFacebookCarousel({ imagenes: ['a', 'b'] })).error, /publicar carrusel/);
    global.fetch = async () => { throw new Error('sin internet'); };
    assert.equal((await publisher.publishFacebookCarousel({ imagenes: ['a', 'b'] })).error, 'sin internet');
  }
));

test('publishInstagramCarousel con esperar no publica hasta que Instagram termina de procesar', () => withEnv(
  { IG_BUSINESS_ACCOUNT_ID: '222', FB_PAGE_ACCESS_TOKEN: 'token-fb' },
  async () => {
    const publisher = freshPublisher();
    const correr = async (status) => {
      const urls = [];
      global.fetch = async (url) => { urls.push(url); return { ok: true, status: 200, json: async () => (url.includes('status_code') ? { status_code: status } : { id: 'c1' }) }; };
      return { r: await publisher.publishInstagramCarousel({ imagenes: ['a', 'b'], texto: 't', esperar: { tries: 1, delayMs: 0 } }), urls };
    };
    const bien = await correr('FINISHED');
    assert.equal(bien.r.success, true);
    const mal = await correr('ERROR');
    assert.match(mal.r.error, /preparar carrusel/);
    assert.ok(!mal.urls.some((u) => u.endsWith('/media_publish')));
  }
));
