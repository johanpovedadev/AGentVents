require('dotenv').config();

const GRAPH_BASE_URL = process.env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0';

/** Lee una variable de entorno requerida o lanza un error descriptivo. */
function requireConfig(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}.`);
  return value;
}

/** Publica texto y, opcionalmente, un enlace en la Página de Facebook configurada. */
async function publishToFacebook({ texto, enlace } = {}) {
  try {
    const pageId = requireConfig('FB_PAGE_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!texto) return { success: false, error: 'Se requiere texto para publicar en Facebook.' };

    const params = new URLSearchParams({ message: texto, access_token: token });
    if (enlace) params.set('link', enlace);

    const response = await fetch(`${GRAPH_BASE_URL}/${pageId}/feed`, { method: 'POST', body: params });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { success: false, error: `Facebook respondió ${response.status}: ${(body.error && body.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: { id: body.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Publica una imagen con pie de foto en la cuenta de Instagram Business vinculada.
 * Sigue el flujo de dos pasos de Graph API: crear el contenedor de medios y luego publicarlo.
 */
async function publishToInstagram({ imagenUrl, texto } = {}) {
  try {
    const igUserId = requireConfig('IG_BUSINESS_ACCOUNT_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!imagenUrl) return { success: false, error: 'Se requiere imagenUrl para publicar en Instagram.' };

    const containerParams = new URLSearchParams({ image_url: imagenUrl, caption: texto || '', access_token: token });
    const containerResponse = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media`, { method: 'POST', body: containerParams });
    const containerBody = await containerResponse.json().catch(() => ({}));
    if (!containerResponse.ok || !containerBody.id) {
      return { success: false, error: `Instagram (crear contenedor) respondió ${containerResponse.status}: ${(containerBody.error && containerBody.error.message) || 'error desconocido'}` };
    }

    const publishParams = new URLSearchParams({ creation_id: containerBody.id, access_token: token });
    const publishResponse = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media_publish`, { method: 'POST', body: publishParams });
    const publishBody = await publishResponse.json().catch(() => ({}));
    if (!publishResponse.ok) {
      return { success: false, error: `Instagram (publicar) respondió ${publishResponse.status}: ${(publishBody.error && publishBody.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: { id: publishBody.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

const MIN_CAROUSEL_ITEMS = 2;
const MAX_CAROUSEL_ITEMS = 10;

/** Crea el contenedor hijo (is_carousel_item) de una imagen del carrusel y devuelve su id. */
async function createCarouselItemContainer(igUserId, token, imagenUrl) {
  const params = new URLSearchParams({ image_url: imagenUrl, is_carousel_item: 'true', access_token: token });
  const response = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media`, { method: 'POST', body: params });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) {
    const detalle = (body.error && body.error.message) || 'error desconocido';
    throw new Error(`Instagram (crear elemento del carrusel) respondió ${response.status}: ${detalle}`);
  }
  return body.id;
}

/**
 * Publica un carrusel de 2 a 10 imágenes en la cuenta de Instagram Business vinculada.
 * Cada imagen se sube primero como contenedor hijo, luego se agrupan en un
 * contenedor padre de tipo CAROUSEL y por último se publica ese contenedor.
 * Con `esperar` (opciones de waitForContainer) espera a que Instagram termine de bajar las imágenes antes de publicar;
 * sin eso a veces responde "Media ID is not available" (ADR-064).
 */
async function publishInstagramCarousel({ imagenes, texto, esperar } = {}) {
  try {
    const igUserId = requireConfig('IG_BUSINESS_ACCOUNT_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!Array.isArray(imagenes) || imagenes.length < MIN_CAROUSEL_ITEMS || imagenes.length > MAX_CAROUSEL_ITEMS) {
      return { success: false, error: `Un carrusel de Instagram necesita entre ${MIN_CAROUSEL_ITEMS} y ${MAX_CAROUSEL_ITEMS} imágenes.` };
    }

    const childIds = [];
    for (const imagenUrl of imagenes) {
      childIds.push(await createCarouselItemContainer(igUserId, token, imagenUrl));
    }

    const containerParams = new URLSearchParams({ media_type: 'CAROUSEL', caption: texto || '', children: childIds.join(','), access_token: token });
    const containerResponse = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media`, { method: 'POST', body: containerParams });
    const containerBody = await containerResponse.json().catch(() => ({}));
    if (!containerResponse.ok || !containerBody.id) {
      return { success: false, error: `Instagram (crear carrusel) respondió ${containerResponse.status}: ${(containerBody.error && containerBody.error.message) || 'error desconocido'}` };
    }

    if (esperar) {
      const status = await waitForContainer(containerBody.id, token, esperar);
      if (status !== 'FINISHED') return { success: false, error: `Instagram (preparar carrusel) no terminó de procesar las imágenes (${status}).` };
    }

    const publishParams = new URLSearchParams({ creation_id: containerBody.id, access_token: token });
    const publishResponse = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media_publish`, { method: 'POST', body: publishParams });
    const publishBody = await publishResponse.json().catch(() => ({}));
    if (!publishResponse.ok) {
      return { success: false, error: `Instagram (publicar) respondió ${publishResponse.status}: ${(publishBody.error && publishBody.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: { id: publishBody.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/** Espera a que Instagram termine de procesar un video (los reels tardan). Devuelve el último status_code. */
async function waitForContainer(containerId, token, { tries = 20, delayMs = 5000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let status = 'IN_PROGRESS';
  for (let i = 0; i < tries; i += 1) {
    const response = await fetch(`${GRAPH_BASE_URL}/${containerId}?fields=status_code&access_token=${encodeURIComponent(token)}`);
    const body = await response.json().catch(() => ({}));
    status = body.status_code || status;
    if (status === 'FINISHED' || status === 'ERROR' || status === 'EXPIRED') return status;
    await sleep(delayMs);
  }
  return status;
}

const GRADUACIONES = ['MANUAL', 'SS_PERFORMANCE'];

/**
 * Publica un reel (video) en Instagram: crear el contenedor REELS con la URL pública del video, esperar a que
 * Instagram lo procese (FINISHED) y publicarlo. `esperar` se puede ajustar en las pruebas.
 *
 * Opciones del reparto (ADR-017):
 *   - prueba: 'MANUAL' o 'SS_PERFORMANCE' → reel de PRUEBA (trial reel): solo lo ven personas que no te siguen.
 *     MANUAL = tú decides en la app si pasa a tus seguidores; SS_PERFORMANCE = Instagram lo pasa solo si le va bien.
 *   - audioId: una canción de la biblioteca de Instagram autorizada para apps (ver buscarAudio). Con volumenMusica y
 *     volumenVideo (0 a 100) se mezcla con tu voz.
 */
async function publishInstagramReel({ videoUrl, texto, esperar, prueba, audioId, volumenMusica, volumenVideo } = {}) {
  try {
    const igUserId = requireConfig('IG_BUSINESS_ACCOUNT_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!videoUrl) return { success: false, error: 'Se requiere videoUrl para publicar un reel.' };
    if (prueba && !GRADUACIONES.includes(prueba)) return { success: false, error: `Reel de prueba: usa MANUAL o SS_PERFORMANCE (llegó ${prueba}).` };
    const params = new URLSearchParams({ media_type: 'REELS', video_url: videoUrl, caption: texto || '', access_token: token });
    if (prueba) params.set('trial_params', JSON.stringify({ graduation_strategy: prueba }));
    else params.set('share_to_feed', 'true');
    if (audioId) {
      const audio = { audio_id: String(audioId) };
      if (Number.isFinite(volumenMusica)) audio.audio_volume = volumenMusica;
      if (Number.isFinite(volumenVideo)) audio.video_volume = volumenVideo;
      params.set('audio_configuration', JSON.stringify(audio));
    }
    const response = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media`, { method: 'POST', body: params });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.id) {
      return { success: false, error: `Instagram (crear reel${prueba ? ' de prueba' : ''}) respondió ${response.status}: ${(body.error && body.error.message) || 'error desconocido'}` };
    }
    const status = await waitForContainer(body.id, token, esperar);
    if (status !== 'FINISHED') return { success: false, error: `Instagram no terminó de procesar el video (${status}).` };
    const publishParams = new URLSearchParams({ creation_id: body.id, access_token: token });
    const publishResponse = await fetch(`${GRAPH_BASE_URL}/${igUserId}/media_publish`, { method: 'POST', body: publishParams });
    const publishBody = await publishResponse.json().catch(() => ({}));
    if (!publishResponse.ok) {
      return { success: false, error: `Instagram (publicar reel) respondió ${publishResponse.status}: ${(publishBody.error && publishBody.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: prueba ? { id: publishBody.id, prueba } : { id: publishBody.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Busca música en la biblioteca de Instagram para apps (Instagram Audio API, GET /ig_audio). Sin texto trae la que
 * está en tendencia. Solo devuelve canciones autorizadas para terceros, así que puede haber menos que en la app.
 * Necesita cuenta Business o Creator conectada a una Página y el login de Facebook (no el de Instagram).
 */
async function buscarAudio({ texto } = {}) {
  try {
    const igUserId = requireConfig('IG_BUSINESS_ACCOUNT_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    const q = new URLSearchParams({ audio_type: 'music', user_id: igUserId, access_token: token });
    if (texto) q.set('search_query', texto);
    const response = await fetch(`${GRAPH_BASE_URL}/ig_audio?${q.toString()}`);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false, error: `Instagram (buscar música) respondió ${response.status}: ${(body.error && body.error.message) || 'error desconocido'}` };
    const canciones = (body.data || []).map((a) => ({ id: String(a.id), titulo: a.title || null, artista: a.display_artist || null }));
    return { success: true, data: canciones };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/** Publica una foto (por URL pública) o un video (file_url) con texto en la Página de Facebook. */
async function publishFacebookMedia({ imagenUrl, videoUrl, texto } = {}) {
  try {
    const pageId = requireConfig('FB_PAGE_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!imagenUrl && !videoUrl) return { success: false, error: 'Se requiere imagenUrl o videoUrl.' };
    const params = new URLSearchParams({ access_token: token });
    let endpoint;
    if (videoUrl) { endpoint = 'videos'; params.set('file_url', videoUrl); params.set('description', texto || ''); }
    else { endpoint = 'photos'; params.set('url', imagenUrl); params.set('caption', texto || ''); }
    const response = await fetch(`${GRAPH_BASE_URL}/${pageId}/${endpoint}`, { method: 'POST', body: params });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { success: false, error: `Facebook (${endpoint}) respondió ${response.status}: ${(body.error && body.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: { id: body.post_id || body.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Publica varias fotos en UNA sola publicación de la Página de Facebook (como un álbum). Primero sube cada foto sin
 * publicarla (published=false) y luego crea la publicación con todas pegadas (attached_media).
 */
async function publishFacebookCarousel({ imagenes, texto } = {}) {
  try {
    const pageId = requireConfig('FB_PAGE_ID');
    const token = requireConfig('FB_PAGE_ACCESS_TOKEN');
    if (!Array.isArray(imagenes) || imagenes.length < MIN_CAROUSEL_ITEMS || imagenes.length > MAX_CAROUSEL_ITEMS) {
      return { success: false, error: `Un carrusel de Facebook necesita entre ${MIN_CAROUSEL_ITEMS} y ${MAX_CAROUSEL_ITEMS} imágenes.` };
    }
    const ids = [];
    for (const url of imagenes) {
      const r = await fetch(`${GRAPH_BASE_URL}/${pageId}/photos`, { method: 'POST', body: new URLSearchParams({ url, published: 'false', access_token: token }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok || !b.id) return { success: false, error: `Facebook (crear foto del carrusel) respondió ${r.status}: ${(b.error && b.error.message) || 'error desconocido'}` };
      ids.push(b.id);
    }
    const params = new URLSearchParams({ message: texto || '', access_token: token });
    ids.forEach((id, i) => params.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
    const response = await fetch(`${GRAPH_BASE_URL}/${pageId}/feed`, { method: 'POST', body: params });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.id) {
      return { success: false, error: `Facebook (publicar carrusel) respondió ${response.status}: ${(body.error && body.error.message) || 'error desconocido'}` };
    }
    return { success: true, data: { id: body.id } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/** Publica en el canal indicado: 'facebook' o 'instagram'. Un arreglo en datos.imagenes publica un carrusel. */
async function publish(canal, datos) {
  if (canal === 'facebook') return publishToFacebook(datos);
  if (canal === 'instagram') {
    return datos && Array.isArray(datos.imagenes) ? publishInstagramCarousel(datos) : publishToInstagram(datos);
  }
  return { success: false, error: `Canal no soportado: ${canal}. Usa 'facebook' o 'instagram'.` };
}

module.exports = { publish, publishToFacebook, publishToInstagram, publishInstagramCarousel, publishInstagramReel, publishFacebookMedia, publishFacebookCarousel, waitForContainer, buscarAudio, GRADUACIONES };
