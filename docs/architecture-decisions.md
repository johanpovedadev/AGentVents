# Decisiones de arquitectura (ADR) — Agente de redes y ventas

Cuando una decisión cambie no se edita el ADR viejo: se agrega uno nuevo que lo reemplaza.

## ADR-001: Reutilizar el repo del hackathon en vez de crear uno nuevo

**Contexto:** el agente de HubSpot del hackathon ya no se usa, pero tenía piezas reutilizables: intérprete de intenciones con Gemini, avisos por Telegram, publicación en Meta, cliente de Lion Platform, modo aprobación y workflows de GitHub Actions con sus secretos.

**Decisión:** convertir este repo en el agente de redes y ventas. Se retiran HubSpot y Slack; se agrega el módulo `services/social/`.

**Consecuencia:** el lenguaje es Node.js (no Python, como se evaluó al principio). La analítica que se necesita (medianas, cocientes, agrupaciones) es sencilla en JavaScript, y queda un solo lenguaje con los bots.

## ADR-002: Licencias leídas de Lion Platform en cada ejecución, fallando cerrado

**Contexto:** el agente sirve a varios tenants y cada uno paga por servicios distintos (`SOCIAL`, `CRM`, `BOT`). Lion Platform ya modela esto con `Tenant.products` y `TenantStatus`.

**Opciones:** (1) consultar `GET /admin/tenants` en cada ejecución (elegida); (2) copiar las licencias a una tabla propia; (3) confiar en una lista en variables de entorno.

**Decisión:** opción 1. Una sola fuente de verdad: si Johan suspende a un cliente o le quita `SOCIAL` en el CRM, la siguiente corrida ya no lo atiende, sin sincronizar nada. Si Lion Platform no responde, nadie recibe servicio y llega un aviso.

**Consecuencia:** el agente entra con la cuenta `SUPER_ADMIN`. La recolección depende de que la API esté despierta; en Koyeb free la primera llamada puede tardar mientras despierta, y `fetch` espera.

## ADR-003: Datos de redes en el esquema `social` de la misma base Neon

**Decisión:** mismo proyecto Neon que el CRM, esquema separado. El CRM lee estas tablas para las gráficas sin integraciones extra; el agente nunca escribe en tablas del CRM.

**Cuándo reconsiderar:** si el uso de almacenamiento pasa de unos 350 MB (el plan gratis da 0,5 GB por proyecto), pasar a pago o a un proyecto Neon aparte.

## ADR-004: Recolección por horario en GitHub Actions, sin servidor propio

**Decisión:** la recolección diaria y los informes semanales corren en GitHub Actions con cron. No necesitan un proceso encendido 24/7.

**Consecuencia:** el horario puede retrasarse unos minutos (por eso se usa el minuto :17 y no :00) y en casos raros saltarse una ejecución; el recolector es idempotente, así que no hay daño. Lo que sí necesita estar encendido (chat por Telegram, webhook de comentarios) se monta en la fase 4 en el servidor 24/7 (ver `deployment.md`).

## ADR-005: Solo APIs oficiales

**Decisión:** Instagram vía Graph API (Business Discovery para competencia) y YouTube vía Data API. TikTok de competencia queda fuera: su Research API prohíbe uso comercial y la alternativa sería scraping.

**Consecuencia:** de la competencia solo se conocen datos públicos; por eso las comparaciones usan el score contra la mediana de cada cuenta, que no necesita alcance.

## ADR-006: Cuentas propias de clientes esperan OAuth (fase 6)

**Contexto:** hoy el agente tiene un solo token de Instagram (el de la cuenta de Johan).

**Decisión:** para cuentas propias de Instagram, el conector verifica que la cuenta pedida sea la conectada; si no, responde "necesita OAuth del cliente (fase 6)". La competencia y YouTube (datos públicos) sí funcionan para cualquier tenant desde ya.

## ADR-007: Telegram como único canal de avisos

**Decisión:** se retira Slack. `notifier.js` se mantiene como capa para que agregar WhatsApp después no toque al resto del código.

## ADR-008: Escucha de mensajes de redes por consulta cada 2 horas (Graph API)

**Contexto:** Johan, 19 nov 2026: "necesitamos escuchar también los mensajes de redes". Los mensajes directos de Instagram y Messenger son prospectos que hoy se quedan fuera de Lion Platform.

**Opciones:** (1) webhook de Meta en un servidor 24/7 (tiempo real, pero exige servidor público y revisión de la app); (2) consultar `/{page-id}/conversations` cada 2 horas desde GitHub Actions (elegida para empezar).

**Decisión:** opción 2. Usa la misma infraestructura de ADR-004, solo APIs oficiales (ADR-005) y no necesita servidor. Los mensajes se guardan en `social.message` (idempotente por id de Meta). Si el tenant tiene licencia `CRM`, cada conversación nueva crea o actualiza un prospecto en Lion Platform, identificado por la etiqueta `ig:<id>` o `fb:<id>`. Telegram solo avisa cuando llegan mensajes nuevos sin responder o algo falla.

**Consecuencia:** hasta 2 horas de demora. Igual que ADR-006, por ahora solo funciona para la página y cuenta conectadas de Johan. Cuando el servidor 24/7 esté listo se puede pasar a webhook sin cambiar la tabla ni el paso al CRM.

## ADR-009: Videos virales de TikTok apagados por defecto; Apify solo con aprobación

**Contexto:** Johan, 18 dic 2026: quiere un agente que encuentre los videos que se están volviendo virales en su nicho (agendas, citas, negocios locales) con sus números y por qué pegaron, para hacer su video diario. ADR-005 dice que TikTok queda fuera porque su Research API prohíbe uso comercial y la otra opción es scraping, que necesita una decisión explícita.

**Opciones:** (1) no tener TikTok; (2) Apify (actor `clockworks~tiktok-scraper`, unos USD 0,20 por cada 1.000 videos) que lee datos públicos; (3) otro servicio pagado.

**Decisión:** el conector `services/social/connectors/tiktok.js` existe con tres modos y arranca **apagado**. `simulado` usa datos falsos para probar todo sin gastar y nunca guarda en la base. `apify` solo corre si están `TIKTOK_SOURCE=apify`, `TIKTOK_APIFY_APROBADO=1` (Johan) y `APIFY_TOKEN`. Mientras falte algo, el recolector y el registro de cuentas saltan TikTok y dicen por qué. El "por qué pegó" lo escribe Gemini solo con `ALLOW_REAL_AI=1`; si no, una regla simple. La IA nunca pone cifras: los números salen del conector y lo que falte es `null`.

**Aprobación:** Johan aprobó Apify para TikTok el 18 dic 2026 (unos USD 0,20 por cada 1.000 videos, en su cuenta). Se enciende en el `.env` del PC con `TIKTOK_SOURCE=apify`, `TIKTOK_APIFY_APROBADO=1` y su `APIFY_TOKEN`; el código sigue arrancando apagado en cualquier otra máquina.

**Precio revisado (18 dic 2026):** la página oficial del actor (https://apify.com/clockworks/tiktok-scraper/pricing) ya no dice USD 0,20: cobra **USD 3,70 por cada 1.000 resultados** en el plan gratis (USD 3,00 en Starter, USD 2,30 en Scale) más USD 0,001 por arranque, y el plan gratis trae USD 5 de crédito al mes. El conector no usa extras de pago (descarga de videos, transcripción, comentarios). Una búsqueda de 4 términos con 20 resultados cada uno son 80 resultados, unos USD 0,30. La aprobación de Johan se dio con el precio viejo: hay que confirmarla con este.

**Consecuencia:** para TikTok, esta decisión reemplaza la exclusión de ADR-005; Instagram y YouTube siguen solo con APIs oficiales. Los ganadores (2× o más sobre la mediana del autor, o del lote si el autor tiene menos de 3 videos) se guardan en `social.viral_video`, idempotente por tenant + red + id.

## ADR-010: El video diario se arma en el PC con FFmpeg y nunca se publica solo

**Contexto:** Johan quiere al menos un video diario usando su archivo de videos y fotos de viajes, con su voz o una voz clonada.

**Decisión:** `services/video/producer.js` elige 3 a 5 tomas del archivo (videos primero, semilla para repetir el mismo resultado), arma un vertical 1080x1920 con titular arriba y subtítulos abajo, y lo deja en `data/videos/` (git lo ignora) con un registro en `social.video_job` en estado `esperando_aprobacion`. La voz puede ser `simulada` (silencio, para probar), `grabada` (un audio de Johan; con `WHISPER_CMD` saca los subtítulos de su voz) o `clonada` (ElevenLabs, solo con `ALLOW_REAL_AI=1` y llaves en `.env`). Publicar sigue pasando por la bandeja con aprobación.

**Formato (Johan, 18 dic 2026):** "uno por semana con mi avatar y lo demás en muñequitos, puede ser un león". `formato.js` decide: con `--formato auto` (por defecto) el día del avatar (lunes, se cambia con `--dia-avatar`) sale el video del avatar, que ya trae su voz; los demás días habla el **león de Lion** encima de las tomas de viaje. El león es un personaje original dibujado con código (`tools/dibujarLeon.py`, dos poses en `assets/personajes/leon/`) y FFmpeg alterna la boca abierta y cerrada mientras corren los subtítulos, sin costo. El avatar con su cara es un video que Johan graba o que sale de un servicio pago (p. ej. HeyGen); no se contrata nada sin su aprobación. Si toca avatar y no hay archivo, sale el león con aviso.

**Video del día:** `videoDelDia.js` une los dos agentes: el mejor viral → `guion.js` escribe un guion propio (toma la idea, no las palabras; máximo 50 palabras, cierra con "escribe GUÍA", sin cifras) → el productor lo arma. La voz del león (Johan, 18 dic 2026) es **Google Cloud Text-to-Speech** (`--voz google` o `VIDEO_VOZ=google`): el plan gratis de ElevenLabs no permite uso comercial y exige atribución, y Google tiene una cuota gratis mensual (1 millón de caracteres en voces Chirp 3 HD; un guion diario usa unos 300). Voz por defecto `es-US-Chirp3-HD-Charon` (Google no tiene es-CO). La llave va en `GOOGLE_TTS_API_KEY` (encabezado, nunca en la URL) y solo corre con `ALLOW_REAL_AI=1`. Sin voz configurada el video sale con subtítulos y el mensaje lo dice.

**El león es Johan (18 dic 2026):** "que sea un clon de león con mi forma de ser". `personalidad.js` guarda cómo es y cómo habla (lo que él dijo de sí mismo) y se puede reemplazar con `data/archivo/personalidad.md` sin tocar código. Las plantillas están escritas en su voz y Gemini recibe la personalidad al inicio del prompt. Su material va en `data/archivo/` (git lo ignora).

**Consecuencia:** el PC necesita FFmpeg. No hay servidor nuevo ni puerto nuevo.

## ADR-011: Publicador y analista del video diario; toma cada 3 segundos y prueba social real

**Contexto:** el plan de contenido define cinco agentes (buscador de virales, base de estadísticas, productor, publicador y analista). Johan, 18 dic 2026: "terminemos lo que faltó de los agentes de redes"; "que cualquier video cambie de toma cada 3 segundos para que la gente no se aburra"; y compartió el informe real del agente del estudio de pilates para usarlo en los guiones.

**Decisión:**
- **Publicador:** `videoDelDia` deja el video en la bandeja de Jarvis (`data/publicar/pendientes`) con su texto y un `.job` con el id de `social.video_job`. Con ✅ sale como reel en Instagram y video en Facebook (ya existía en `metaPublisher`), y `publishQueued` registra la publicación y los ids de cada red (migración 005). Nada se publica solo. TikTok queda fuera hasta que TikTok apruebe la app (sin eso sus videos salen privados).
- **Analista:** `scripts/analistaSemanal.js` cruza cada video publicado con su última foto de métricas, los mensajes con "GUÍA" de las 48 h siguientes y, para la cuenta propia, los prospectos nuevos de Lion Platform en esas 48 h. Gana el que trajo conversaciones, no el de más vistas. Propone los 7 videos siguientes con la semana tipo del plan (avatar el lunes, león los demás) y marca como "medidos" los de hace más de 7 días.
- **Toma cada 3 segundos** (`VIDEO_SEGUNDOS_TOMA`, `--segundos-toma`). Si hay menos clips que tomas, se repite el clip con otro pedazo del video. El avatar va de corrido, sin cortes, porque trae su propia voz.
- **Prueba social:** `pruebaSocial.js` guarda los números del informe del 18 dic 2026 (96 mensajes en 15 chats en 7 días; 41 en 10 chats en un día). Son los únicos números que un guion puede traer (lista blanca). Sin teléfonos de clientes y sin el nombre del estudio hasta que la dueña dé permiso: el guion dice "un estudio de pilates en Bogotá".

**Consecuencia:** el analista depende de que el recolector diario mida la cuenta de Instagram y de que la escucha de mensajes (ADR-008) esté corriendo; si falta un dato, sale "sin datos aún" y no 0.

## ADR-012: Agente de branding con la ficha del personaje del león

**Contexto:** Johan, 18 dic 2026: "necesitamos un agente de branding, psicología, PNL y marketing para que diseñe un personaje que enamore, que enganche". Los personajes de marca que funcionan (Juan Valdez, Phillie Phanatic, Duo de Duolingo) tienen algo en común: se ven y hablan igual durante años. Si cada guion de la IA inventa su propio tono, el león nunca se vuelve "alguien". Investigación y fuentes en `docs/marca/personaje-leon.md`.

**Decisión:** `services/branding/ficha.js` guarda la ficha del personaje (nombre, historia, rasgos, voz, frases, lo que nunca hace con su patrón, cómo se ve, cómo conecta, series). Johan cambia solo lo que quiera en `data/archivo/ficha-personaje.json` (o `BRANDING_FICHA`); un archivo dañado no tumba el video: se usa la base y se avisa. `services/branding/agenteBranding.js` la aplica en dos puntos:
1. **Antes de escribir:** `guion.js` le pasa a Gemini la ficha después de la personalidad de Johan (ADR-010). Si lo que vuelve rompe la ficha (promete resultados, mete afán falso o miedo, habla técnico, no habla en primera persona, copia un personaje famoso), se usa la plantilla y se avisa, igual que con las cifras.
2. **Antes de armar:** `videoDelDia.js` marca el guion (personaje, firma, texto para la publicación), le pasa al productor la carpeta del dibujo del personaje y pone en el mensaje de Telegram si cumple la ficha.

La PNL se trata como lo que el público entiende por ella: tiene poca evidencia (Sturt et al., 2012), así que solo se usa lo que coincide con comunicar bien (las palabras del cliente, su problema primero). Nada manipulador.

**Nombre y enfoque (Johan, 18 dic 2026):** se llama **Lion**, como sus redes Ruta de Viaje Lion, y es un león viajero. "Más que glamour... nos tenemos que centrar en el avatar objetivo; lo importante es que ese león venda": la ficha guarda los avatares de cliente (citas, pedidos, turismo, automatizaciones) y una rotación por día; el agente le dice a la IA a qué cliente le habla el video de hoy. Las automatizaciones no entran a la rotación: se ofrecen a quien ya compró.

**Voz y métodos de venta (Johan, 18 dic 2026):** "busca una voz que dé autoridad para la venta" y métodos probados. La ficha guarda `vozTTS` (es-US-Chirp3-HD-Orus, firme; alternativas Sadaltager, Alnilam, Charon) y la voz de Google la usa cuando `GOOGLE_TTS_VOZ` está vacío. `metodosVenta` lista Cialdini, aversión a la pérdida, StoryBrand, PAS y Made to Stick con su nivel de evidencia, y entra al prompt del guionista. Neuroventas ("cerebro reptiliano") queda fuera por falta de evidencia. `pnpm muestras-voz` deja una muestra por voz (solo con `ALLOW_REAL_AI=1` y la llave; cuota gratis de Google).

**Consecuencia:** sin IA nueva, sin gasto y sin puerto. Las pruebas usan IA simulada. Cambiar al personaje (nombre, frases, dibujo, voz) es editar un JSON, no código. `pnpm marca` muestra la ficha.

## ADR-013: Virales gratis con YouTube Shorts (API oficial) como fuente por defecto

**Contexto:** el 18 dic 2026 se revisó el precio de Apify para TikTok (USD 3,70 por cada 1.000 resultados en el plan gratis, no USD 0,20) y Johan pidió una opción gratis. Las alternativas revisadas en fuentes oficiales:
- **TikTok Research API:** solo para investigadores independientes o académicos sin ánimo de lucro, con solicitud aprobada (https://developers.tiktok.com/doc/about-research-api/). Un negocio no califica.
- **Librerías de código abierto que leen TikTok o Instagram sin API** (scraping): gratis, pero van contra los términos de esas redes, se rompen cuando cambian la página y chocan con la regla 3 de AGENTS.md. Descartadas.
- **Instagram Graph API, búsqueda por hashtag:** oficial y gratis, pero no da vistas ni el autor del video (solo likes y comentarios), máximo 30 hashtags distintos cada 7 días, y pide la función Instagram Public Content Access (https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-hashtag/top-media). Queda para después.
- **Apify plan gratis:** USD 5 de crédito al mes sin tarjeta; al acabarse se pausa sin cobrar (https://apify.com/pricing). Alcanza para unos 1.350 videos de TikTok al mes. Sigue disponible con `--fuente tiktok`.
- **YouTube Data API v3:** oficial, gratis con la `YOUTUBE_API_KEY` que ya usa el recolector, con cuota diaria (unas 100 búsquedas al día; https://developers.google.com/youtube/v3/determine_quota_cost). Da vistas, likes, comentarios y suscriptores del canal.

**Decisión:** el buscador de virales usa YouTube Shorts por defecto (`services/social/connectors/youtubeVirales.js`): `search.list` con `videoDuration=short`, `order=viewCount`, región CO e idioma es de los últimos 90 días, luego `videos.list` y `channels.list` en grupos de 50. Misma interfaz que el conector de TikTok, así que `viralFinder` solo elige la fuente (`--fuente`, `VIRALES_FUENTE`; por defecto `youtube`) y guarda la plataforma en `social.viral_video.platform`. Modo `YOUTUBE_VIRALES=simulado` para probar sin red. TikTok con Apify queda igual (ADR-009) y no se activa solo.

**Consecuencias:** cero costo y sin riesgo con los términos de las redes. YouTube Shorts no es TikTok: el público y los formatos se parecen pero no son iguales, así que de vez en cuando conviene comparar con TikTok usando el crédito gratis de Apify.

## ADR-014: Virales de Instagram gratis por Business Discovery; lo demás de Instagram y TikTok, manual

**Contexto:** Johan pidió (18 dic 2026) más opciones gratis para Instagram y TikTok. Revisadas en fuentes oficiales:
- **Instagram Business Discovery** (https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery): con nuestra cuenta de empresa se leen los datos públicos de otra cuenta Business o Creator: seguidores y sus publicaciones con likes, comentarios y `view_count`, que según la referencia de IG Media (https://developers.facebook.com/docs/instagram-platform/reference/instagram-media) solo existe en Business Discovery. No sirve para cuentas personales ni con restricción de edad. Gratis y dentro de las reglas de Meta.
- **Instagram por hashtag:** sin vistas ni autor (ver ADR-013).
- **Biblioteca de anuncios de Meta:** la web muestra los anuncios activos de cualquier anunciante, útil para ver a la competencia a mano. La API (`ads_archive`, https://developers.facebook.com/docs/graph-api/reference/ads_archive/) solo devuelve anuncios que llegaron a la Unión Europea o que son políticos o sociales, así que no sirve para anuncios comerciales de Colombia.
- **TikTok Creative Center** (https://ads.tiktok.com/business/creativecenter/): tendencias de hashtags y videos por país y por industria. Sin cuenta solo muestra los 3 primeros; con una cuenta gratis de TikTok for Business se ve el ranking completo. No tiene API pública: es para mirarlo a mano.
- **TikTok Display API** (https://developers.tiktok.com/doc/display-api-overview/): lee el perfil y los videos públicos de quien autoriza la app (Login Kit + producto aprobado). Sirve para medir los videos propios de Johan, no para buscar virales de otros.
- **TikTok Research API:** solo investigadores sin ánimo de lucro (ADR-013).

**Decisión:** nueva fuente `instagram` del buscador (`services/social/connectors/instagramVirales.js`): recibe una lista de cuentas (`--cuentas`, o `VIRALES_IG_CUENTAS`), trae hasta 50 videos o reels recientes de cada una por Business Discovery con `view_count`, y el buscador compara cada reel contra la mediana de su propia cuenta. Las cuentas que no se pueden leer se saltan y se avisan en el mensaje. Modo `IG_VIRALES=simulado` sin red. Creative Center y la Biblioteca de anuncios quedan como revisión manual; la Display API de TikTok queda para el analista de los videos propios cuando Johan quiera pedir la aprobación.

**Consecuencias:** cero costo. Solo funciona con cuentas profesionales, y la lista de cuentas la mantiene Johan.


## ADR-015: El analista mide también los videos subidos a mano y avisa si el recolector se quedó sin datos

**Fecha:** 19 dic 2026. **Origen:** Johan preguntó qué pasó con el analista y si "la cuenta de donde sacamos las API colapsó".

**Contexto:** el analista solo encontraba un video si el publicador lo había marcado con su número de Instagram (✅ en la bandeja). Johan sube los videos a mano como borrador (regla de sus redes), así que el analista nunca tenía videos que medir. Además, Meta responde "Invalid OAuth access token" cuando un token se daña, y ese texto quedaba callado porque el filtro de "todavía no está conectado" buscaba la palabra OAuth.

**Decisión:**
- El analista enlaza cada video del día sin número con el primer reel o video de la cuenta propia publicado en las 72 h siguientes a armarlo, que ningún otro video tenga. Si dos videos caen en el mismo reel, gana el más viejo.
- El analista avisa si la última foto de métricas de la cuenta propia tiene 2 días o más, o si no hay ninguna.
- El filtro de avisos calla solo "OAuth del cliente" (fase 6), no cualquier OAuth. El código 190 de Meta se traduce a "Token de Meta vencido o inválido".
- `pnpm revisar-llaves` pregunta a Instagram y YouTube con la llamada más barata si las llaves responden, sin mostrarlas.
- El analista corre en Oracle cada lunes a las 7:30 (`agentvents-analista`).

**Consecuencias:** un reel que no es el video del día pero sale en esas 72 h se puede enlazar por error; el riesgo es bajo porque se publica un video al día. Si pasa, se corrige poniendo `ig_media_id` a mano en `social.video_job`.

## ADR-016: Virales medidos contra su propio creador y banco de ganchos validados

**Fecha:** 19 dic 2026. **Origen:** Johan aprobó "medir virales de verdad" y el banco de ganchos: "que se validen los videos de la competencia y también de cuentas grandes" (ejemplos: melisaescobarta, vilmanunez).

**Contexto:** el buscador ya calculaba un score atípico, pero en YouTube casi nunca salían 3 videos del mismo canal en una búsqueda, así que comparaba contra la mediana de todo el lote: un video de una cuenta grande con muchas vistas parecía "viral" aunque estuviera en su normal, y el de una cuenta pequeña que se disparó quedaba escondido.

**Decisión:**
- `youtubeVirales.creatorBaselines` trae los últimos 20 videos subidos de cada canal candidato (máximo 15 canales por búsqueda: `channels.list` → lista *uploads* → `playlistItems.list` → `videos.list`, unas 25 unidades de la cuota gratis) y se quedan los Shorts (3 min o menos). El score compara cada video contra la mediana de **sus otros** videos (mínimo 5). Si no se puede, cae a la búsqueda (3+ del autor) y luego al lote, y el mensaje lo marca como "dato flojo". Instagram ya medía contra la cuenta (Business Discovery trae los reels de cada cuenta).
- Banco de ganchos (`services/social/ganchos.js`, tabla `social.hook_bank`, migración 006): de cada video medido se guarda el gancho (título del Short o primera línea del reel), su tipo por reglas fijas (POV, error común, secreto, lista, antes y después, historia, pregunta, cómo hacer), el grupo (competencia o cuenta grande: por la lista `--grandes` / `VIRALES_CUENTAS_GRANDES` o, si no, 100.000 seguidores o más) y si quedó **validado** (rindió 2× o más de lo normal de su creador).
- `rankingTipos` ordena los tipos por cuántos creadores distintos los validan (una fórmula que solo le sirve a una cuenta no es fórmula), luego por cantidad y mediana de score.
- El guionista toma el tipo ganador: en plantilla cambia el titular por uno de `TITULAR_POR_TIPO`; con Gemini le da el tipo y hasta 3 ejemplos "solo para ver la estructura, sin copiar palabras". Sigue la regla de no inventar cifras.
- `pnpm ganchos` corre cuentas grandes, competencia (Instagram) y búsquedas de YouTube en un solo informe.

**Lo que no se hace:** no se descargan videos de otros para transcribir lo que dicen en los primeros 3 segundos; va contra las condiciones de YouTube e Instagram. El gancho es el texto que la API entrega, que casi siempre es el mismo que aparece escrito en pantalla.

**Consecuencias:** más llamadas a YouTube (siguen siendo gratis). Una cuenta grande con un video normal ya no aparece como viral. El banco crece con cada búsqueda real; lo simulado no se guarda.

## ADR-017: Un video maestro sin música de ninguna red, repartido por API (TikTok como borrador)

**Fecha:** 19 dic 2026. **Origen:** Johan: "en TikTok lo publico de una vez y le subo la música; si lo subo a Instagram y después a TikTok hay veces molesta por la música; si lo subo de TikTok a Instagram funciona bien". Quiere TikTok en automático y de ahí repartir a Instagram, YouTube Shorts y donde sirva.

**Contexto (fuentes oficiales, revisadas el 19 dic 2026):**
- TikTok Content Posting API tiene dos caminos. *Direct Post* (scope `video.publish`): mientras la app no pase la auditoría de TikTok, todo lo publicado queda privado, y la guía de contenido obliga a una pantalla con privacidad elegida a mano sin valor por defecto, vista previa y consentimiento (https://developers.tiktok.com/doc/content-posting-api-get-started, https://developers.tiktok.com/doc/content-sharing-guidelines). *Upload* (scope `video.upload`): el video llega a la bandeja de TikTok del usuario como borrador y "no se publica hasta que el usuario lo termina en TikTok"; máximo 5 borradores sin publicar en 24 h (https://developers.tiktok.com/doc/content-posting-api-get-started-upload-content). Las apps no pueden poner marcas de agua ni logos.
- Instagram: `trial_params` con `graduation_strategy` MANUAL o SS_PERFORMANCE crea reels de prueba por API (changelog del 3 dic 2025, https://developers.facebook.com/docs/instagram-platform/content-publishing). La Instagram Audio API (`GET /ig_audio`, `audio_configuration` al crear el reel) pone música de la biblioteca autorizada para apps (https://developers.facebook.com/docs/instagram-platform/content-publishing/audio-api/). Instagram no recomienda reels con logos de otras apps (Adam Mosseri, oct 2024).
- YouTube `videos.insert` acepta los permisos `youtube.upload`, `youtube` o `youtube.force-ssl` y tiene su propio cupo de subidas (https://developers.google.com/youtube/v3/docs/videos/insert). La API no pone música de la biblioteca de YouTube.

**Decisión:**
- El video que arma el agente es el **maestro**: sin marca de agua y sin música de ninguna red. Nunca se baja un video de TikTok para subirlo a otra red.
- Con el ✅ en Jarvis, `publishQueued` reparte ese mismo archivo: TikTok como **borrador** (Upload, `tiktokPublisher.js`; Johan le pone la música de TikTok y publica), Instagram como reel (opcional música de Instagram con `IG_AUDIO_ID` o `IG_AUDIO_BUSCAR`), YouTube como Short **privado** (`youtubePublisher.js`; opcional una canción libre de derechos mezclada bajita con `YOUTUBE_MUSICA`) y Facebook como antes. Así cada red solo ve su propia música.
- Lo que ya salió en una red queda en `.hecho` y un reintento no lo vuelve a publicar. `social.video_job` guarda `tiktok_publish_id` y `youtube_video_id`.
- Por defecto el video del día va a TikTok solo si está conectado, y a YouTube solo con `YOUTUBE_SUBIR=1` (las llaves de YouTube ya existen para los comentarios).
- Reels de prueba (`reelsDePrueba.js`, `pnpm reels-de-prueba`): si un video del día rinde 2× o más de la mediana de los tuyos de los últimos 14 días, se arman 2 versiones con otro gancho en los primeros 3 s (los tipos que más ganan en el banco) y quedan en Jarvis como reels de prueba (`.prueba`), solo para no seguidores. Graduación MANUAL por defecto. Las versiones no cuentan en el analista (`es_prueba_de`).

**Lo que hace Johan (no lo puede hacer un agente):** pedir en developers.tiktok.com el producto Content Posting API con `video.upload` y registrar la dirección de regreso; autorizar su TikTok una vez (`pnpm tiktok-autorizar`) y poner el refresh token en el `.env`; poner música en el borrador de TikTok y publicarlo; pasar a público el Short privado; decidir en Instagram qué reel de prueba pasa a sus seguidores.

**Consecuencias:** TikTok sigue teniendo un paso a mano (la música), que es justo lo que Johan quiere hacer allá. Si TikTok aprueba algún día la auditoría, se puede cambiar a Direct Post sin tocar el resto. La Audio API puede tener menos canciones que la app.


## ADR-018: Ventas por WhatsApp desde Oracle con Evolution, sin navegador (20 dic 2026)

**Contexto.** El envío del plan de ventas corría como tarea de Cowork con el Chrome del PC de Johan (WhatsApp Web). Si
el PC estaba apagado o se acababa la cuota de Claude, no salía nada. El 313 ya está vinculado en Evolution en Oracle
(escucha y estados). Johan: "pásalo", "que sean menos, por ahí 5 diarios y seguimientos", y a quien ya lleva 2 o 3
seguimientos "validar otros mensajes o qué oferta de valor podemos brindarles".

**Decisión.**
- `scripts/enviarPlanVentas.js` (PM2, lun–vie 9:35) manda el plan por `POST /message/sendText/johan313` de Evolution.
- El plan de las 6:00 guarda los mensajes en `data/plan_ventas/<fecha>.json`; el envío los lee de ahí (sin leer las
  notas de cientos de prospectos).
- Mismas validaciones de la tarea de Cowork (`services/salesSender.js`), máximo 5 nuevos, seguimiento solo si respondió
  alguna vez, pausas al azar de 4 a 9 min, horario de oficina, parada inmediata ante límite o bloqueo.
- Lo enviado queda en `data/ventas_enviados.json` y en el CRM (outreach-sent, próximo paso y nota "ENVIADO").
- Con 2 seguimientos enviados (`VENTAS_MAX_SEGUIMIENTOS`), el plan no repite: propone un mensaje nuevo con oferta de valor
  y lo deja como nota "PROPUESTA" en el CRM. No se envía solo.
- Apagado por defecto (`VENTAS_ENVIO=1` lo prende), para no mandar doble con la tarea de Cowork.

**Por qué.** Sin navegador gasta casi nada en el servidor y no depende del PC ni de la cuota de Claude. Para recordarlo:
"Evolution es el teléfono; el plan es la lista; el envío solo marca".

**Riesgo.** Mandar por una API no oficial puede hacer que WhatsApp bloquee el número si se manda mucho; por eso pocos
mensajes al día, pausas largas y parada ante cualquier aviso.

## ADR-019: Reporte y agente del blog en Oracle por las API de Google (20 dic 2026)

**Contexto.** El reporte del blog (jueves) y el agente del blog (viernes) eran tareas de Cowork que leían Search
Console, AdSense y el Planificador de palabras clave en el Chrome del PC de Johan y editaban en Blogger con el mouse.
El 18 dic fallaron por el límite semanal de Claude, y sin el PC prendido no corren. Johan: "subamos los del blog". Con
los datos del reporte vio que lo que más rinde es actualizar las guías de "cómo llegar".

**Decisión.**
- Permiso de Google UNA vez desde el PC (`scripts\windows\autorizar_google_blog.bat` → `scripts/blogAutorizar.js`):
  OAuth con regreso a 127.0.0.1 (el puerto se revisa antes, regla de Johan), con el mismo cliente OAuth del proyecto
  de Google Cloud que ya usa YouTube. El refresh token queda en el `.env` (`GOOGLE_BLOG_REFRESH_TOKEN`) y
  `mudar_agentvents_oracle.bat` lo sube al servidor (`~/agentvents/.env`, permisos 600). Nunca se escribe en un chat.
- Permisos pedidos: `webmasters.readonly`, `adsense.readonly`, `blogger` y `adwords` (este último para no volver a
  autorizar cuando llegue el token de desarrollador de Google Ads).
- `scripts/blogReporte.js` (PM2, jueves 5:50): Search Console (28 días vs 28 anteriores, páginas y consultas), AdSense
  (7 y 28 días) y las entradas de Blogger. Recomienda 2 entradas con muchas impresiones y CTR bajo o puesto 5–20, sin
  tocar lo actualizado hace menos de 60 días; las guías de "cómo llegar" pesan el doble (`BLOG_PRIORIDAD`). Guarda
  `data/blog/reporte_<fecha>.json` y manda el resumen a Jarvis.
- `scripts/blogAgente.js` (PM2, viernes 6:10): toma la primera recomendación sin borrador pendiente, le pasa a la IA la
  entrada y las búsquedas reales de Search Console, revisa la propuesta (no más corta, "En resumen", datos
  estructurados válidos, sin precios nuevos, solo el WhatsApp 573138777115, sin comentarios HTML) y la deja como
  BORRADOR en Blogger con la etiqueta `propuesta-actualizacion`. Si no pasa la revisión no guarda nada.
- Publicar es `scripts/blogPublicar.js --borrador <id>`, sin tarea programada: solo cuando Johan dice "sí". Copia la
  propuesta sobre la entrada original (PATCH) y borra el borrador.
- IA: DeepSeek (compatible con OpenAI) o Gemini, solo con `ALLOW_REAL_AI=1`; en pruebas, `redactorSimulado`.
- Planificador de palabras clave por la API de Google Ads (`services/blog/keywordPlanner.js`): listo pero apagado
  hasta tener `GOOGLE_ADS_DEVELOPER_TOKEN` y `GOOGLE_ADS_CUSTOMER_ID`.
- `instalar_agentvents.sh` ahora conserva `data/` entre versiones (antes cada actualización la dejaba vacía).

**Por qué.** Las API oficiales de Google no necesitan navegador ni el PC, y casi no gastan en el servidor. Para
recordarlo: "OAuth es prestar la llave una vez; refresh token es la llave que dura; access token es el pase de una hora".

**Límite.** La tarea de Cowork verificaba precios y horarios en sitios oficiales con el navegador. El servidor no
navega: la IA no puede agregar datos nuevos y marca "(por confirmar)" lo dudoso; esa verificación queda para Johan al
revisar el borrador.


## ADR-021: Tu cuenta de TikTok se mide gratis por la Display API oficial (20 dic 2026)

**Contexto.** Johan publica primero en TikTok (desde el borrador que deja el publicador, ADR-017), pero el analista
solo medía Instagram. La única forma de leer TikTok era Apify (ADR-009), que es de pago y Johan no aceptó el precio.

**Decisión.**
- `services/social/connectors/tiktokPropio.js` lee TU cuenta con la Display API: `GET /v2/user/info/` (seguidores y
  número de videos, scope `user.info.stats`) y `POST /v2/video/list/` (vistas, likes, comentarios y compartidos de cada
  video público, scope `video.list`). Máximo 3 páginas de 20 por corrida. Guardados, alcance y tiempo visto: `null`.
- Mismo token que el publicador; la autorización pide los scopes de `TIKTOK_SCOPES` (por defecto solo `video.upload`,
  para no romper lo que ya está aprobado). Llega apagado: `TIKTOK_PROPIO=apagado | simulado | api`.
- El recolector usa este conector para la cuenta propia de TikTok (`is_competitor = false`); Apify queda solo para la
  competencia. Lo simulado nunca se guarda.
- El analista enlaza cada video del día con el primer video tuyo de TikTok publicado en las 72 h siguientes
  (`video_job.tiktok_media_id`, migración 007), suma las vistas de las dos redes y avisa si TikTok deja de traer datos.
  `tiktok_publish_id` es el id del borrador y no sirve para medir.

**Por qué.** Es oficial, gratis y es la red donde más se publica. Para recordarlo: "Display API = la vitrina de TUS
videos; Research API = la de todos, pero solo para investigadores".

**Límite.** La API no entrega los mensajes directos de TikTok: los chats con GUÍA se siguen contando por Instagram y
Messenger. La app necesita aprobados los scopes de lectura en developers.tiktok.com.

## ADR-022: La oficina de agentes se dirige con una jornada fija, sin un "jefe" con IA (20 dic 2026)

**Contexto.** El anuncio de la "oficina de 9 agentes" trae un jefe que reparte el trabajo. El doc "Oficina de 9
agentes: qué es real y qué te sirve" (19 dic 2026) concluyó que Johan trabaja solo y el orden es siempre el mismo
(buscar, armar, describir, publicar con ✅, medir), así que un jefe con IA gasta tokens sin decidir nada nuevo. Faltaba
saber de un vistazo qué agente está listo y qué le falta.

**Decisión.**
- `services/oficina/oficina.js` + `pnpm oficina`:
  - `--estado`: tablero de los 9 agentes (listo, falta algo, descartado) con el motivo en palabras de negocio. Solo
    revisa si la variable existe en el `.env`; nunca muestra su valor.
  - Jornada: en hora de Bogotá, lunes estudio de virales, todos los días video del día, domingo analista. `--solo`
    fuerza una tarea. Si una falla, sigue con las demás; un solo resumen a Jarvis con `--telegram`.
- La jornada nunca publica (el video queda en la bandeja para el ✅) y **no se programa sola**: ponerla en PM2 u Oracle
  es decisión de Johan.
- La descripción con "Escribe GUÍA" que arma la marca ahora sí es el texto del post (`bandeja.textoDelPost`).

**Por qué.** Código con orden fijo = cero tokens, fácil de probar y de explicar en una entrevista. Para recordarlo:
"orquestador = director de orquesta: no toca, solo dice quién entra".

**Descartados.** Jefe con IA (lo reemplaza la jornada) y clonación de cara (costo y etiqueta de IA; Lion es animado).

## ADR-023: Reporte semanal de referentes (Martell y Hormozi) gratis, en Oracle (20 dic 2026)

**Contexto.** Johan: "yo no ponerme a analizar video por video, sino que se haga automático y que me llegue el reporte", sobre las cuentas de Dan Martell y Alex Hormozi. Instagram no deja leer esos perfiles sin iniciar sesión, y TikTok solo se puede leer con Apify, que es de pago (ADR-009).

**Decisión.** `scripts/reporteReferentes.js` (PM2 en Oracle, `agentvents-referentes`, domingo 8:00) junta en un solo mensaje para Jarvis:
- Instagram: el buscador de virales con fuente `instagram` (Business Discovery, ADR-014) sobre `REFERENTES_IG` (por defecto `danmartell,hormozi,fedecaball`; Fede Caball se sumó el 23 dic 2026): los reels que rinden 2× o más de lo normal de su propia cuenta, con gancho, tema, formato y cómo adaptarlo. Los ganadores y ganchos se guardan como en cualquier búsqueda.
- YouTube: la prueba de competencia (`competitorProbe`) sobre `REFERENTES_YOUTUBE` (por defecto `@DanMartell,@AlexHormozi`): suscriptores, frecuencia, top 3 y temas del dueño de pyme que no tocan. ~6 unidades de cuota de 10.000 diarias.
- Otras cuentas del nicho (ampliado el mismo día; Johan: "que vaya buscando en esas cuentas y en todas las cuentas de Instagram y de redes sociales"): el buscador de virales con fuente `youtube` busca Shorts en CUALQUIER canal por `REFERENTES_BUSQUEDAS` (por defecto: agendar citas whatsapp, conseguir clientes negocio, automatizar whatsapp negocio, clientes estudio de pilates) y el mensaje lista los creadores nuevos que pegaron, para que Johan decida si los agrega a la lista. En Instagram no hay forma gratis de buscar en todas las cuentas: la búsqueda por hashtag no da vistas ni autor (ADR-013), así que ahí solo se leen las cuentas de la lista.
- TikTok: apagado; el mensaje lo dice. Se activa solo con el sí de Johan a Apify.

**Consecuencias.** Cero costo en APIs; la búsqueda abierta gasta ~430 unidades de cuota de YouTube por semana. La explicación de cada ganador usa la IA real solo con `ALLOW_REAL_AI=1` (unos pocos videos por semana). Business Discovery solo lee cuentas Business o Creator; si alguna no se puede leer, el mensaje lo avisa y sigue con las demás. Se instala con `mudar_agentvents_oracle.bat` desde el PC.

## ADR-024: La oficina de contenido corre sola en Oracle a las 9:00 (20 dic 2026)

**Contexto.** Johan, por llamada el 20 dic 2026, dijo que sí a "programar la oficina de contenido para que corra sola
a las 9 de la mañana". Esto reemplaza la línea de ADR-022 que dejaba la programación para después. En el servidor no
están sus fotos de viaje (el `.bat` de mudanza no sube `data/`) y Jarvis, que lee la bandeja `/publicar`, corre en su
PC, así que un video que se quede en una carpeta del servidor nadie lo vería.

**Decisión.**
- `agentvents-oficina` en `deploy/oracle/ecosystem.oracle.config.js`: `scripts/oficina.js --telegram`, todos los días
  a las 9:00 (hora de Bogotá, `cron_restart`, termina sola). No abre puertos.
- La jornada ya no incluye al analista: él tiene su propia tarea (lunes 7:30) y correrlo dos veces repetiría el resumen.
  Queda `--solo analista` para correrlo a mano.
- Video con Lion sin fotos: si la carpeta del archivo no existe o está vacía, el productor usa `assets/fondos/` (cuatro
  fondos propios con los colores de la ficha, `tools/dibujarFondos.py`) y lo avisa. Los videos solo de viajes siguen
  necesitando las fotos.
- Con `--telegram` llegan el resumen y el archivo del video (`telegramNotifier.sendVideo`, límite de 50 MB de la API de
  bots; el video del día pesa 1 a 2 MB). El video también queda en la bandeja del servidor por si Jarvis se muda allá.
- El instalador avisa si falta FFmpeg y no lo instala solo.

**Por qué.** Así el video del día existe aunque el PC esté apagado, y Johan lo recibe donde ya mira. Para recordarlo:
"cron = despertador; PM2 = el que se acuerda de ponerlo cada noche".

**Límite.** Sin `VIDEO_VOZ=google` y su llave en el `.env`, el video sale sin voz (lo dice el tablero). La oficina
nunca publica: subirlo como borrador sigue siendo de Johan.

## ADR-025: La oficina se ve en Lion Platform y Lion, el jefe, revisa cada trabajo (20 dic 2026)

**Contexto.** Johan (llamada, 20 dic 2026): quiere ver en Lion Platform cómo trabajan sus agentes, como "botsitos"
que se vean trabajando, qué hacen, cada cuánto trabajan y qué hicieron en su último informe. Y aclaró que el jefe es
Lion: "él va a ser el que valide lo que hagan los demás". ADR-022 había descartado un jefe con IA.

**Decisión.**
- AGentVents escribe; Lion Platform solo lee, en la misma base (esquema `social`, migración 008):
  - `social.agente`: catálogo (nombre, puesto, qué hace mientras trabaja, tarea de PM2 y su `cron`). Lo escribe
    `scripts/registrarAgentes.js` en cada instalación, tomando la hora de `ecosystem.oracle.config.js`.
  - `social.job_run` (ya lo usaban el recolector y los mensajes) suma `tenant_id`, `resumen` (primera línea del
    informe, máx. 300 letras, nunca textos de clientes), `espera_aprobacion`, `revision` y `revision_motivo`.
- `services/oficina/registro.js` anota cada corrida (RUNNING → OK/FAILED). Si la base falla, el agente trabaja igual.
- Lion revisa con reglas fijas, **sin IA** (`services/oficina/lion.js`): el video necesita archivo, guion que cumpla la
  ficha, descripción con GUÍA y duración de 5 a 90 s; el estudio necesita 10 virales y alguna recomendación; el
  analista se aprueba y avisa si no hubo videos. Lo devuelto no espera el ✅ y su archivo no llega a Telegram: llega el
  motivo. Johan sigue dando el ✅ final antes de publicar. El jefe deja de estar "descartado" en el tablero.

**Por qué.** Una sola fuente de verdad (la base) y cero tokens. Para recordarlo: "control de calidad = el que revisa
antes de que salga de la fábrica".

## ADR-026: Todos los agentes que corren en el servidor salen en la Oficina (20 dic 2026)

**Contexto.** Johan (llamada, 20 dic 2026): "los agentes que estén funcionando, los agentes de WhatsApp, todos los
agentes que tengamos corriendo". El blog, las ventas del 313, los referentes, los comentarios de YouTube y los informes
corrían en PM2 sin anotar sus corridas.

**Decisión.**
- `scripts/conRegistro.js <job> [--solo-estado] <script> [args]` envuelve la tarea sin tocar su código: la corre como
  proceso hijo, reenvía su salida y anota en `social.job_run` si salió bien (código 0) y la primera línea que imprimió.
- En `ecosystem.oracle.config.js`, la función `conRegistro(job, tarea)` pone esa envoltura a seguimientos, informes de
  ventas y marketing, ventas del 313, blog (reporte y agente), referentes y comentarios de YouTube. El recolector, los
  mensajes, la oficina y el analista ya anotan solos.
- Ventas del 313 va con `--solo-estado`: se anota "Terminó bien" o "Falló", nunca su mensaje, que puede traer nombres
  de clientes.
- El catálogo (`services/oficina/catalogo.js`) suma esos 8 agentes con su puesto y lo que hacen mientras trabajan.
  Los bots de WhatsApp y Leo Financiero los pone Lion Platform desde su propia tabla `bots`.

**Por qué.** Una sola forma de anotar, sin tocar cada tarea. Para recordarlo: "envoltura = sobre: la carta (la tarea)
va igual, el sobre (el registro) solo anota cuándo salió y cómo llegó".

## ADR-027: El video de la oficina sale completo, con voz, y se sube solo como borrador o privado (20 dic 2026)

**Contexto.** Johan (llamada, 20 dic 2026): "ya quedó las claves de la API para que ya no se suba la voz manual, sino
que haga todo el video completamente... automatizar todo el proceso de subir los videos desde que se crean". Su regla
sigue: nada sale en público sin su ✅. Antes, la oficina de Oracle armaba el video sin voz si `ALLOW_REAL_AI` no estaba
en 1, y el video solo llegaba a Telegram para que él lo subiera a mano.

**Decisión.**
- La tarea `agentvents-oficina` de PM2 lleva `VIDEO_VOZ=google` y `ALLOW_REAL_TTS=1`. `ALLOW_REAL_TTS` prende **solo**
  la voz de Google (`voice.vozRealPermitida`), no el guion con Gemini ni el resto de la IA. La llave sigue siendo
  `GOOGLE_TTS_API_KEY` del `.env`; el instalador solo dice si está, nunca la muestra.
- Si Google no responde, el video no se arma y Lion lo devuelve con el motivo: no sale un video mudo como si nada.
- Cuando Lion aprueba el video, `services/oficina/subida.js` lo deja como **borrador en TikTok** (bandeja de la app) y
  como **Short privado en YouTube** (privacidad `private` fija, aunque `YOUTUBE_PRIVACIDAD` diga otra cosa).
  `OFICINA_SUBIR` elige las redes (por defecto `tiktok,youtube`; `no` lo apaga) y solo acepta esas dos: Instagram y
  Facebook publican de una vez por su API, así que siguen esperando el ✅ en Jarvis.
- Cada red que subió queda anotada en la bandeja (`.hecho`) para que un ✅ después no la repita, y `social.video_job`
  pasa a `esperando_aprobacion` con sus ids (`jobs.registrarBorradores`). Cuando Johan lo publica en TikTok, el
  analista lo encuentra y lo pasa a `publicado`.
- El borrador de TikTok llega sin texto (la API de bandeja no lo deja poner), así que el mensaje de Telegram trae la
  descripción lista para copiar y pegar.
- Un video sin voz no se sube. Una red sin conectar o que falla se cuenta en el resumen y no frena la otra.

**Por qué.** Johan solo tiene que abrir TikTok, pegar el texto y publicar. Para recordarlo: "borrador = cajón cerrado;
publicar = vitrina. La oficina llena el cajón; la vitrina la abre Johan".

## ADR-028: Salón de pruebas de Instagram: el mismo video en 6 estilos y varios ganchos, con un ✅ por lote (20 dic 2026)

**Contexto.** Johan (dictado, 20 dic 2026): "un salón de pruebas en Instagram… sacar varios videos con varios estilos,
con varios ganchos… subirlos a reel de prueba… validar cuáles funcionan mejor… que quede automático". Ya existían los
reels de prueba de ADR-017, pero solo cambiaban el gancho del video que ya había ganado, y los 6 estilos de Lion eran
bocetos fijos fuera del repo.

**Decisión.**
- **Estilos por FFmpeg, sin IA ni Python** (`services/salon/estilos.js`): vector, cómic, pizarra y pixel son filtros
  sobre el video maestro; chat y solo texto se arman con un fondo de color y subtítulos `.ass` (libass) con la voz y el
  texto del maestro. El gancho va siempre arriba, los primeros 3 segundos, igual en todos.
- **Una variable a la vez** (`services/salon/salon.js`): ronda de **estilos** (6 estilos, el mismo gancho) y, si hubo
  ganador, ronda de **ganchos** (ese estilo con 5 ganchos: el original y los 4 del Doc de Martell y Hormozi: problema
  del dueño, dos opciones, promesa y nicho). El gancho con número queda fuera hasta tener la cifra real (regla 5).
- **Un ✅ por lote**: cada versión entra a la bandeja con un `.lote`. `scripts/publicar.js lista` las junta en una
  tarjeta; `publicar` de cualquier pieza aprueba el lote entero (`.aprobado`) y `descartar` lo descarta entero. Jarvis
  y `lion-ctl.sh` no cambian de órdenes. Nunca se publica sin ese ✅, aunque `AUTO_APPROVE_ACTIONS` esté prendido: un
  reel de prueba es público para quien no te sigue.
- **PM2 `agentvents-salon` cada 15 min (7–22)**: sube lo aprobado (con `publishQueued`, que ya recuerda en qué red
  salió cada pieza), mide a las 72 h (`SALON_HORAS_MEDIR`) por el id de cada reel (`/insights`, no la lista de
  publicaciones, porque un reel de prueba puede no salir ahí) y arma el siguiente lote cada `SALON_CADA_DIAS` (3).
- **Ganador**: el de más vistas, si tiene al menos 100 (`SALON_MIN_VISTAS`) y le saca 20 % a la segunda. Si no, "sin
  ganador claro": mejor decir que no se sabe que inventar.
- Tabla `social.experimento` y columnas `experimento_id`, `estilo`, `gancho_id` en `social.video_job` (migración 009).
  Las versiones llevan `es_prueba_de` = el maestro, así el analista no las cuenta como videos normales.

**Por qué.** Cambiar dos cosas a la vez no dice cuál funcionó. Con un ✅ por lote Johan aprueba una vez y el resto
corre solo. Para recordarlo: "una variable a la vez, como el experimento de las plantas y la luz en el colegio".

**Riesgos y cosas sin confirmar.**
- Que la app de Meta de Johan publique reels de prueba (`trial_params`) y que Instagram entregue los insights de un
  reel de prueba por la API: se ve en la primera corrida real (PR #55 revisa los permisos sin publicar).
- Pocas vistas por versión pueden dejar rondas sin ganador; por eso el mínimo de vistas y el empate explícito.
- El tiempo de las frases en chat y solo texto se reparte por el largo del texto, no por la voz real: puede ir un poco
  adelantado o atrasado frente a la voz.

## ADR-029: Tu negocio en Lion Platform es "Lion", no el 1 (20 dic 2026)

**Contexto.** El salón, la oficina y los referentes usaban el negocio 1 cuando no se les decía otro. En Lion Platform
el 1 es Mundo Helados (el primero que se creó) y nadie tenía la licencia SOCIAL, así que Jarvis decía "El tenant 1 no
tiene licencia activa de SOCIAL". Johan es el administrador de todo y su marca necesita su propio negocio.

**Decisión.** `services/negocioPropio.js` busca el negocio por su slug (`SOCIAL_TENANT_SLUG`, por defecto `lion`).
Si no existe lo crea con SOCIAL por la API de administración (la cuenta del agente es SUPER_ADMIN); si existe sin
SOCIAL, se la suma sin quitarle nada. `SOCIAL_TENANT_ID` en el `.env`, si está, sigue mandando. Lo usan el salón, la
oficina, el analista y el reporte de referentes cuando no reciben `--tenant`.

**Por qué.** Por nombre no hay que saber qué número le tocó al negocio en cada base, y el seed es idempotente (si ya
está, no hace nada). Se hizo por la API y no con una migración de Flyway porque la V28 la tiene otro PR abierto de
lion-platform-api. Para recordarlo: "buscar por nombre, no por número".

## ADR-030: Lo que dejó el primer video y el embudo de 3 etapas quedan en el código de la oficina (21 dic 2026)

**Contexto.** El primer video hecho con IA ("Vivía AMARRADO a mi negocio", reel de prueba del 20 dic) tuvo 187
vistas, 7 s de tiempo promedio, 100 % de omisiones y 0 seguidores nuevos; la retención cae de 100 % a cerca de 35 % en
el primer segundo y nadie llega al final de sus 45 s. De los que se quedaron, 50 % dio me gusta y 50 % lo guardó.
El mismo día Johan pidió que la oficina use el embudo de 3 etapas de un video de referencia sobre ganar seguidores
(atraer con contenido práctico, que el dueño se identifique con su problema, autoridad con casos).

**Decisión.** `services/video/lecciones.js` guarda el primer video con sus números y cinco lecciones, todas marcadas
como hipótesis (la muestra es de 2 espectadores): gancho sobre el dolor del que mira y no en primera persona,
movimiento desde el segundo 0, 15 a 20 s (tope 30), mantener el fondo del mensaje y medir todo en el salón. Las leen:
- el guionista (`guion.js`): no usa el tipo de gancho "historia" y la IA recibe las lecciones en el prompt;
- Lion (`oficina/lion.js`): anota como nota, sin devolver, un video de más de 20 s o un gancho en primera persona;
- el productor (`ffmpeg.js`): Lion da saltos grandes en el primer segundo y medio;
- el salón (`salon/salon.js`): si el gancho del maestro es una historia, la ronda de estilos usa el gancho del
  problema, y avisa si el maestro pasa de 30 s;
- la jornada (`scripts/oficina.js`): deja el primer video con su medición en el registro de videos del CRM
  (`/content-posts`), una sola vez.
El embudo vive en el mismo archivo con sus nombres de marketing: TOFU (atraer: tips, tutoriales paso a paso, listas y
herramientas gratis; meta alcance y seguidores), MOFU (identificar: problemas y errores del dueño, romper creencias y
cómo lo resuelve el agente; meta "esta persona tiene la solución") y BOFU (vender: el agente en acción, casos con
resultados, antes y después; meta ventas). El guionista etiqueta cada video (`embudo: 'TOFU' | 'MOFU' | 'BOFU'`) y
`etapaSiguiente` mantiene la mezcla: pide un tutorial si en los últimos 3 videos no hubo uno y si no rota
TOFU → MOFU → BOFU. Si el tema del viral no es de la etapa que toca, manda la etapa. El tutorial sin IA es real y se aplica hoy (Herramientas para la
empresa de WhatsApp Business: bienvenida, ausencia y respuestas rápidas). Las cifras de los casos del video de
referencia son del que vende la clase y no se usan.

**Por qué.** Guardarlo en el código (y no en una nota) hace que cada corrida lo aplique sin que nadie lo repita, y
queda en el historial de Git con el porqué. Notas y no bloqueos porque con tan pocos datos es hipótesis: el salón de
pruebas es el que confirma o tumba cada regla. Truco para recordarlo: "post mortem" = anotar qué pasó y qué cambia.

## ADR-032: Videos muy coloridos por defecto

**Contexto:** Johan, 20 dic 2026: "la idea es que cambie cada 3 segundos para que la gente no se aburra y está muy colorido". El cambio de toma cada 3 s ya estaba (ADR-011, `VIDEO_SEGUNDOS_TOMA`).

**Decisión:** cada toma (video o foto de fondo) pasa por `eq=saturation=1.5:contrast=1.06` en FFmpeg. Se cambia con `VIDEO_SATURACION` (o la opción `saturacion` del productor); 1 deja los colores como vienen. Aplica a todo lo que arma el productor: video del día, oficina y avatar.

**Consecuencia:** el salón de pruebas aplica sus estilos encima del video ya armado, así que en los estilos que también suben la saturación el color sale más fuerte; si un estilo gana en el salón, ese manda.

## ADR-033: "Respondió" es que respondió una persona, y los mensajes de ventas no llevan oferta (21 dic 2026)

**Contexto.** El 21 dic 2026 el 313 le escribió a Taavá Studio como "negocio nuevo", con "5 cupos de fundador con el
primer mes gratis". Taavá ya había recibido un mensaje en agosto (campaña por CSV, fuera del CRM) y solo había
contestado con su saludo automático de WhatsApp Business. Ese mismo día Matisse Peluquería contestó con su bienvenida
automática. Johan: "está reenviando mensajes a los que respondieron con el auto mensaje" y "por ahora el precio no lo
vamos a mostrar".

**Decisión.**
1. Un seguimiento (S) o la promo (P) solo sale si respondió una PERSONA. Lo decide la IA leyendo la conversación
   (`services/respuestaReal.js`), no una lista de frases (regla de Johan: no parches, que la IA entienda). Sin IA, o si
   la IA no contesta claro, no sale: falla cerrado.
2. Antes de escribirle a un negocio nuevo (N) se mira el chat del 313 en Evolution (`historial`, `findMessages`), no
   solo el CRM. Si ya había chat, no sale y queda en el CRM para revisar. Si Evolution no deja mirar, tampoco sale.
3. Ningún mensaje automático lleva precio ni oferta. La promo de fundadores queda apagada hasta `VENTAS_PROMO=1` y,
   cuando se prenda, sin precio. El envío revisa el texto final y salta el que traiga oferta ("trae oferta").
4. Primer mensaje corto: un párrafo de 3 líneas, saludo natural ("Hola, equipo de…"), el problema afirmado y una
   pregunta. Si la IA escribe de más, sale la plantilla corta.

5. La revisión también va en el PLAN de las 6 a. m. (Oracle), no solo en el envío: el plan lo puede mandar la tarea de
   Cowork del PC, que lee las notas PLAN del CRM. Lo que no debe salir no entra al plan, lo mande quien lo mande
   (validación en el productor). El plan dice al final a quién dejó por fuera y por qué ("🧹 Revisión antes del plan").

**Límites.** Evolution solo ve lo que guardó del 313; si el chat de agosto no se sincronizó al vincularlo, no lo ve.
Lo de fondo es pasar los contactos de la campaña por CSV al CRM.

**Para recordarlo:** "un contestador no es una persona".

## ADR-034: El plan aprende de los mensajes que sí recibieron respuesta (21 dic 2026)

**Contexto.** Johan: "necesitamos que los agentes validen cuáles funcionan y cuáles no, por qué no están funcionando,
todas las estadísticas ... mirar un patrón de cuáles fueron los que sí respondieron ... porque los últimos que hemos
enviado ninguno lo han respondido". Y: "esos envíos ... hasta que terminen esos contactos y no volvemos a manejar".

**Decisión.**
1. `services/ventasAprendizaje.js` mira cada negocio al que le escribimos: el primer mensaje nuestro y qué pasó
   (respondió una persona, demo o más, solo automático, nunca respondió). Cuenta por mes, versión A/B, con o sin
   oferta, largo, enlace, firma y tipo de negocio. Las cifras salen de las conversaciones; la IA solo decide si
   respondió una persona y escribe en palabras lo que ve en esas cifras, sin números nuevos.
2. Corre antes del plan de las 6 a. m. (mismo trabajo `agentvents-seguimientos`, sin tarea nueva en PM2). Guarda en
   `data/ventas_aprendizaje.json` los mensajes que sí funcionaron y los que no, y el plan escribe los nuevos guiándose
   por ellos (sin copiar precios, ofertas ni enlaces). El reporte va a Jarvis solo los lunes;
   `node scripts/estadisticasVentas.js --telegram` lo saca cuando se quiera.
3. Caché por conversación (`data/ventas_resultados_cache.json`): una conversación que no cambió no vuelve a gastar IA.
4. Contactos: cuando se acaban los negocios cargados, el plan lo dice y sigue solo con seguimientos. No se cargan más
   (no hay tarea programada que cargue prospectos; `buscarHeladerias.js` es a mano).

**Para recordarlo:** "contar antes de opinar".

## ADR-035: Los avisos pasan por el cartero (21 dic 2026)

**Contexto.** Johan (21 dic 2026) veía a los agentes "perdidos": unos 15 le escribían directo por Telegram, cada uno a
su hora, y algunos avisos llegaban dos veces. Aceptó el plan "un dueño, un cartero, un tablero" y dijo: "Sí, arranca
cartero de avisos en Telegram".

**Decisión.** `notifier.broadcast(texto, opts)` entrega primero al cartero de saas-bot (`bot-wasap/cartero.js`, en
Oracle `127.0.0.1:8105`) cuando hay `CARTERO_URL`. El cartero manda lo urgente ya y junta el resto en dos resúmenes al
día. Si no hay `CARTERO_URL` o el cartero no contesta, el aviso sale directo como antes (nada se pierde).
- Por defecto todo es `resumen`. Son `urgente` (`notifier.urgente`) solo los avisos de alguien que espera o de algo que
  se aprueba hoy: mensajes de redes sin responder, comentarios con GUÍA o MAC, el texto que acompaña al video de la
  oficina y a la vista previa del salón, y las acciones pendientes de aprobación.
- El agente sale del nombre de la tarea en PM2 (`agentvents-analista` → `analista`) o de `CARTERO_AGENTE`.
- Los videos (`sendVideo`) siguen yendo directo: el cartero solo lleva texto.

**Consecuencias.** Se prende poniendo `CARTERO_URL` en `~/agentvents/.env` cuando el cartero esté corriendo. Los
informes del lunes (7:30 a 8:20) llegan juntos en el resumen de las 6:30 p. m. en vez de uno por uno.

## ADR-036: Disección de videos con FFmpeg + Gemini, y horarios desde tu propia cuenta (23 dic 2026)

**Contexto.** Johan (23 dic 2026) pidió "validar desde la nube un skill para ver los videos de redes" y que los agentes
"vean los videos y los disecciones paso a paso, cómo se hicieron, y los horarios". Prueba hecha ese día desde la nube
de Claude: la red de esa sesión no deja entrar a YouTube, TikTok, Instagram ni Facebook (ni con yt-dlp ni con el
navegador, que muestra errores o pide verificación), pero FFmpeg sí mide un video que ya está en disco. Los skills de
este tipo más usados (video-content-analyzer de bradautomates, ~1.000 instalaciones y 348 estrellas; claude-watch)
hacen lo mismo: bajan el video con yt-dlp y lo hacen mirar por Gemini o por Claude.

**Decisión.**
1. `services/video/diseccion.js` separa tres pasos: medir (FFmpeg, gratis), mirar (Gemini con la File API, o el
   enlace público de YouTube directo, solo con `ALLOW_REAL_AI=1`) y comparar (las lecciones de ADR-030).
2. No se baja ningún video con herramientas que raspan las redes (yt-dlp, scrapers): rompe la regla 3. El video entra
   como archivo, como enlace de YouTube o por el `media_url` oficial de Instagram Business Discovery (siguiente paso).
   TikTok sigue por Apify, de pago, solo con el sí de Johan (ADR-009).
3. Gemini Flash-Lite (`aiModel.js`) porque ya es la IA del agente y entiende video con audio; las pruebas usan el
   analista simulado.
4. Horarios: `services/social/horarios.js` mide TU cuenta contra TU cuenta (vistas / mediana de la cuenta) por franja
   de 2 h y día en hora de Bogotá. No se usa la métrica `online_followers` de Instagram porque Meta ya no la lista en
   la referencia de Account Insights.

**Consecuencias.** Corre donde haya FFmpeg (PC u Oracle). Sin llave de Gemini la disección dice solo lo medido y lo
avisa. Falta conectar `media_url` de Business Discovery para traer solos los reels de referencia.

**Para recordarlo:** "medir, mirar, comparar".


## ADR-037: reels con movimiento en Remotion (23 dic 2026)

El reel de Navidad se rehízo en Remotion para que nada entre quieto (chat que se escribe solo, cámara, barridos,
subtítulos karaoke, sonido sintetizado). Detalle, medidas y cómo armarlo en `remotion/README.md`.

## ADR-038: reel que enseña (TOFU) y piezas compartidas de Remotion (23 dic 2026)

Primer reel que enseña un truco de WhatsApp Business para ganar seguidores, sin vender. Las piezas repetidas pasaron
a `remotion/src/kit/`. Detalle en `remotion/README.md`.

## ADR-039: el gancho del video va a los estados del 313, nunca el video completo (23 dic 2026)

**Contexto.** Johan dijo que "no está funcionando lo del envío de WhatsApp" y aclaró que era lo de los estados y chats
del 313. Revisando el código: ningún programa llevaba los videos a WhatsApp. La oficina sube borradores a TikTok y
YouTube, y la bandeja publica en Instagram, Facebook y YouTube con su ✅, pero el paso de WhatsApp de cada publicación
(`publicacion-*.md`) era a mano. Los estados automáticos del 313 (saas-bot, `escucha-313` en Oracle) solo recibían el
blog, y ese vigilante está apagado desde el 15 dic. Su regla: en estados y chats de WhatsApp va un gancho con el link
del video en la red, no el video completo, para que la vista y el like cuenten allá.

**Decisión.** Una "red" más en la bandeja, `whatsapp`, que se procesa de última con el ✅ de Jarvis:
`services/publisher/estadoWhatsapp.js` saca la portada del video (un cuadro del segundo 1, FFmpeg) y escribe un `.txt`
con el gancho (el `.gancho` de la pieza, que ahora es el titular del video del día, o la primera línea del post sin
hashtags) y el link de Facebook. Deja los dos en `WA_ESTADOS_DIR`, la carpeta de estados pendientes del 313, y el
publicador de estados de saas-bot lo sube en su próxima franja al azar (mañana, mediodía o tarde). Primero escribe el
texto, luego la foto con nombre `.parcial` y la renombra al final: el publicador nunca toma una foto a medias o sin
texto. Si Facebook falla, el estado no sale y la pieza queda en pendientes; el reintento usa el id de Facebook ya
anotado y no vuelve a publicar allá. `redesPorDefecto` suma `whatsapp` solo si `WA_ESTADOS_DIR` está puesta.

**Lo que no hace.** No escribe en chats de contactos: mandar el mismo mensaje a muchas personas que no lo pidieron es
publicidad, y eso lo decide y lo envía Johan (por ejemplo con una lista de difusión de WhatsApp Business). YouTube no da
link mientras el Short esté privado, así que el link es el de Facebook.

**Para recordarlo:** "al estado va la vitrina, no la tienda".

## ADR-040: voz de Lion para videos ya armados, con una fila de voz (24 dic 2026)

**Contexto.** Algunos reels se arman por fuera de la oficina (el de "lo que aprendí con el agente de Meta" se hizo con
Python en la nube) y salen mudos, con subtítulos. La voz de Lion (Google, ADR-027) solo existía dentro del productor de
la oficina, y la llave está en el `.env` del PC y del servidor, no en la nube. Johan pidió: "mándalo a los agentes para
que le coloquen voz".

**Decisión.** Una fila de voz: `data/voz/pendientes` (lo que llegue al servidor) y `contenido/voz` (lo que viaja en el
paquete del PC con `mudar_agentvents_oracle.bat`). Cada video `.mp4` lleva su guion por frases `.voz.json`
(`inicio`, `fin`, `voz`) y, si quiere, sus textos de la bandeja (`.txt`, `.gancho`, `.redes`, `.prueba`).
`services/video/ponerVoz.js` lee cada frase con `prepareVoice` (la misma voz de la ficha), la acelera hasta 1,35x si
no cabe (y avisa cuál acortar), la pone en su segundo con `adelay` + `amix` y copia los cuadros del video tal cual.
El resultado va a la bandeja de Jarvis con sus textos; publicar sigue esperando el ✅ en `/publicar`. Lo hecho se anota
en `data/voz/hechos.json` para no repetirlo. En Oracle: `agentvents-poner-voz` cada 15 min de 7 a 22, con
`VIDEO_VOZ=google` y `ALLOW_REAL_TTS=1` (solo la voz, no Gemini). Con la voz en "simulada" no manda nada a la bandeja.

**Consecuencias.** Para darle voz a un video armado afuera basta dejarlo en la fila; el primero es
`contenido/voz/reel-meta-lion.mp4` (reel de prueba en Instagram, borrador en TikTok, Short privado en YouTube). El repo
es público: en `contenido/voz` solo van videos que igual se van a publicar, sin datos de clientes ni fotos privadas.

## ADR-041: Lion en 3D con Blender, actuando un plan que sale del guion (24 dic 2026)

**Contexto.** Johan quiere videos como los de las cuentas que le gustan: una mascota 3D tipo Pixar hablando en un
estudio, con subtítulo grande. Para la herramienta escogió "Blender gratis" (sin pagar Kling, Hedra ni Veo). La
muestra del 23 dic funcionó, pero la boca seguía una lista de tiempos escrita a mano y la cara se veía preocupada.

**Decisión.** Tres piezas, cada una en lo suyo:
1. `services/video/lion3d.js` (Node, se prueba con node:test): guion → **plan** cuadro por cuadro. Boca por sílabas
   (núcleos vocálicos del español; la *a* abre más, la *o* y la *u* redondean), parpadeos con semilla fija, cabeza y
   cejas que acompañan cada frase, poses de brazos con hombro y codo (saludo, señalar, explicar, pensar, celebrar,
   mirar a cámara) con cambio suave, saltico al celebrar y plano de cámara por frase (medio, cerca, lado).
2. `tools/lion3d/lionEstudio.py` (Blender): arma a Lion y el estudio con primitivas y **solo actúa el plan**. Cara
   nueva: ojos grandes con dos brillos, párpado que tapa un poquito (mirada amable), cejas en arco, mejillas, hocico de
   dos cojines, nariz brillante, sonrisa, dientes y lengua dentro de la boca, melena de mechones y brazos con codo.
3. `tools/lion3d/armarReelLion3d.py` (Pillow + FFmpeg): subtítulos, tarjetas de los pasos (entran con resorte; la del
   paso 2 prende el interruptor, la del paso 3 escribe el mensaje), música sintetizada y "pop" en cada tarjeta.

**Por qué así.** Lo que piensa (tiempos, boca, gestos) queda en JavaScript con pruebas y sin Blender; Blender y
Python solo dibujan. Cambiar el guion cambia todo el video sin tocar el 3D. Todo es original (sin modelos, texturas ni
música de terceros) y no gasta tokens de IA.

**Costo.** Sin GPU en la nube: unos 15 s por cuadro a 540x960 con 16 muestras (≈1 h 40 min para un reel de 16 s). El
Blender de Ubuntu no trae OpenImageDenoise, así que el grano se limpia con `hqdn3d` al armar. Sin voz: se pone en el PC
con `lineas-voz.json`, como los demás videos. Detalle en `tools/lion3d/README.md`.

## ADR-042: todos los videos hechos pasan a la fila de voz y Jarvis te manda el archivo (24 dic 2026)

**Contexto.** Johan pidió que todos los videos ya hechos pasen a los agentes para ponerles voz, y que apenas la tengan
Jarvis se los mande para subirlos él. La fila de voz (ADR-040) solo le avisaba con texto que el video estaba en
`/publicar`; el archivo no le llegaba. Y los reels en `agente-redes/listos-para-bandeja` pedían copiarlos a mano a
Oracle, igual que poner `WA_ESTADOS_DIR` en el `.env` del servidor.

**Decisión.**
1. `procesarFila` acepta `enviarVideo`: después de ponerle la voz, manda el archivo con voz por Jarvis (`sendVideo`
   de `telegramNotifier`) con el gancho y el texto para pegar en el pie. Si pesa más de 49 MB no lo intenta (Telegram
   recibe hasta 50 MB) y si Telegram falla avisa; en los dos casos el video sigue en la bandeja. `pnpm poner-voz
   --telegram` (lo que corre Oracle cada 15 min) lo usa.
2. A `contenido/voz` pasan los siete videos terminados que faltaban, con su guion por frases y sus textos: citas 9 p. m.,
   pedidos en hora pico, turismo 2 a. m., miedos de los bots, Año Nuevo, Navidad con movimiento (Remotion) y tres trucos
   de WhatsApp. Navidad y tres trucos llevan Facebook y el estado del 313 (Johan lo escogió); los demás, prueba en
   Instagram, borrador en TikTok y Short privado en YouTube. Quedan por fuera muestras, comparaciones y versiones
   repetidas (experimento "mi historia" V1–V6, salón de pruebas, muestras, la Navidad plana que ya está como
   `navidad-24-gorro`) y "mi historia", que Johan ya subió con su voz.
3. `instalar_agentvents.sh` pone solo `WA_ESTADOS_DIR` si saas-bot está en el servidor y se puede escribir en la
   carpeta de estados del 313: un paso menos a mano.

**Guardas.** Una prueba recorre `contenido/voz`: cada video con sus cinco compañeros, frases que no se montan y caben
en su tramo (sílabas a 6,2 por segundo, máximo 1,25x), redes válidas, Instagram como prueba y sin precio ni oferta.
Ningún video lleva fotos de personas. Nada se publica sin el ✅ de Johan.

## ADR-043: reels en tiza hechos con código propio (24 dic 2026)

**Contexto.** Johan siente los videos monótonos y le gustan los de tiza que se van moviendo, con escena nueva cada 3
segundos. Los proyectos gratis que se revisaron piden un modelo de imágenes, salen horizontales o no traen licencia clara.

**Decisión.** `tools/tiza/tiza.py` (Python + Pillow + numpy + FFmpeg): cada dibujo es una lista de trazos con el mismo
número de puntos, así una escena se transforma en la siguiente. El primer reel, `tiza-llego-tarde` (20 s, 6 escenas), va
a la fila de voz: prueba en Instagram, borrador en TikTok y Short privado en YouTube.

**Costo.** Un minuto por reel en 4 núcleos, sin tarjeta gráfica y sin gastar tokens.

**Ojo.** No hay datos independientes de que la tiza enganche más; se mide contra el estilo de siempre.

## ADR-044: la música y los efectos quedan bajitos debajo de la voz de Lion (24 dic 2026)

**Contexto.** Al poner la voz (ADR-040) se tiraba el sonido del video. Cuatro de los once videos de la fila traen
música o efectos propios (tiza, Navidad con movimiento, tres trucos y Lion en 3D) y salían solo con la voz, más planos.

**Decisión.**
1. `probeSonido` mide el volumen máximo del video. Los otros siete traen una pista en silencio total, así que no basta
   con preguntar si hay pista. Un video mudo se arma con el mismo filtro de antes.
2. Si suena, su sonido va a la mitad y se agacha más mientras Lion habla (*ducking*, `sidechaincompress`), con un
   limitador al final para que no sature. En fácil: la radio baja la canción cuando entra el locutor.
3. En `hechos.json` se anota `fondo`. Los videos que recibieron la voz antes de este cambio y perdieron su música se
   repiten solos una vez, y Jarvis avisa que es una versión nueva. Los que ya se publicaron por la bandeja no.
   Para repetir otro: `pnpm poner-voz --telegram --rehacer nombre` (o `a,b`, o `todos`).

**Medido** con voz simulada a volumen normal (unos -19 dB): la música queda entre 14 y 21 dB por debajo de la voz
mientras habla y sube en las pausas; ningún video satura. Con la voz real de Google falta oírlo.

## ADR-045: historias de Lion en 3D con cambio de escena cada 3 segundos (24 dic 2026)

**Contexto.** A Johan los videos le parecían monótonos: un plano y Lion hablando. Pidió guion contado como historia, un
cambio cada 3 segundos, algo de tiza y que diera autoridad. El estudio del 24 dic mostró que la escena sola de la silla
vacía está muy repetida y que funcionó mejor el video que enseguida daba los pasos.

**Decisión.**
1. `services/video/historia3d.js`: el guion es una lista de **tomas**. El plan pega una con otra y **falla** si alguna
   pasa de 3,2 s: la regla queda en el código y no en la memoria de nadie. También reparte el subtítulo por palabras.
2. `tools/lion3d/historia/`: cada toma 3D es una función del tiempo; las de tiza se dibujan con Pillow. El muñeco sale a
   `lionModelo.py` para que el estudio y las historias usen el mismo Lion.
3. Render con el paquete oficial `bpy` de pip, que trae OpenImageDenoise: 6 muestras por cuadro salen limpias.

**El dato que dice Lion.** "En clínicas, recordar bajó las faltas una cuarta parte": metaanálisis de Robotham y otros,
BMJ Open 2016;6:e012116 (25 % menos ausencias con avisos: 15 % contra 21 %). Es de citas médicas, no de salones, y por
eso el video lo dice.

**Costo.** Unos 7 s por cuadro a 648x1152 en 4 núcleos (615 cuadros 3D, algo más de una hora). Sin tokens de IA.

**Para recordarlo:** "si no cambia, se van".

**Corrección del mismo día.** El mensaje del día antes decía "¿Vienes mañana a la 1:00?", justo lo que el carrusel
"Deja de preguntar ¿sí vienes mañana?" pide no hacer. Ahora los dos dicen "¿Te la dejo lista o la cambiamos?". Para que
un video corregido reemplace al que ya recibió la voz, la pieza puede traer un archivo `.version`: si cambia, la fila
la repite una vez y pisa la anterior en la bandeja. Lo que ya se publicó por la bandeja no se repite solo.

## ADR-046: la voz de Lion nunca se monta sobre la siguiente frase (25 dic 2026)

**Contexto.** El reporte de Jarvis del 24 dic mostró frases que "no caben ni a 1,35x" en cinco videos (Navidad con
movimiento, tres trucos, Lion 3D del mensaje de ausencia, la silla vacía y la tiza). La fila de voz solo avisaba: igual
ponía cada frase en su segundo, y la que no cabía seguía sonando encima de la siguiente. Midiendo con esos avisos, la voz
de Google dura unas 4 sílabas por segundo **contando su silencio del principio y del final**, y los guiones estaban
hechos para 5,8. Además, 3 videos no le llegaron a Johan por un "fetch failed" suelto de Telegram (arreglado en el PR 87
con 3 intentos).

**Decisión.**
1. `recortarSilencio`: antes de medir, FFmpeg le quita a cada frase el silencio del principio y del final
   (`silenceremove` + `areverse`). Si falla o casi no queda audio, se usa el original.
2. `programarFrases` (puro, con pruebas): cada frase puede usar su tramo **y el silencio hasta la siguiente**; si aun así
   no cabe a 1,35x, la siguiente espera a que termine (+0,08 s) en vez de montarse. Avisa si una frase entra más de
   0,3 s tarde o si la voz se pasa del final del video. Garantía: nunca suenan dos frases a la vez.
3. Los cinco videos, corregidos y con `.version` nueva para que la fila los rehaga y Jarvis los mande otra vez:
   Navidad con movimiento y tres trucos con frases más cortas (re-render en Remotion, subtítulo igual a lo que dice
   Lion); la tiza con 1,6 s más en la escena del mensaje (re-render, 21,7 s); Lion 3D y la silla vacía sin re-render (el
   texto ya coincide y el nuevo programa usa el silencio entre frases). Año Nuevo, citas 9 p. m. y pedidos en hora pico
   también suben de versión para que le lleguen.

**Pendiente.** `RITMO` de `lion3d.js` sigue en 5,8 sílabas por segundo porque `historia3d.js` (ADR-045) arma sus tomas
de 3 s con él; bajarlo a ~4,6 cambia esas historias y se decide con ellas.

## ADR-047: reels 2D con capas y cámara viva, y la historia de Lion y la oveja (25 dic 2026)

**Contexto.** Johan pasó una cuenta de ropa de ciclismo que engancha contando un dato que sorprende y deja el producto
para el final, y pidió "algo así con lo de nosotros". Se vieron 5 de sus reels (uno casi completo y cuatro por partes, sin
audio). Lo que se repite: el segundo 1 contradice algo que uno cree, se entra "por dentro" a la causa, se prueba con un
número gigante, sale un consejo que sirve hoy y el producto aparece en una sola frase. Se copió la estructura; historia,
dibujos, textos y música son propios.

**Decisión.**
1. `tools/oveja/`: motor 2D en Python con `skia-python` (vectores con degradados y brillo, sin navegador ni Remotion).
   Cada escena es función del tiempo; los golpes de dibujo y sonido se amarran a la palabra con `cuando('palabra')`.
2. Primer reel, `lion-oveja-tres-segundos` (50,6 s, 10 escenas): Lion peluquero mira el celular tres segundos y le deja un
   trasquilón a la clienta. Va a la fila de voz con `.prueba` MANUAL: lo sube Johan.
3. El guion va a unas 4 a 4,6 sílabas por segundo, el ritmo medido en el ADR-046.

**El dato que dice Lion.** Altmann, Trafton y Hambrick, *Journal of Experimental Psychology: General* (2014), unas 300
personas: interrupciones de 2,8 s subieron los errores de secuencia de 2,0 % a 4,3 % ("el doble") y las de 4,4 s de 1,8 % a
5,8 % ("el triple"). Son estudiantes en una tarea por pasos en computador, no salones: el video y la descripción lo dicen.

**Costo.** Unos 2 minutos de render en 4 núcleos, sin tokens de IA. Letra Poppins (licencia OFL incluida).

**Para recordarlo:** "primero el dato, al final el producto".

## ADR-048: Jarvis manda el video y la descripción en dos mensajes, listos para publicar (26 dic 2026)

**Contexto.** Johan sube a mano los videos que le manda Jarvis mientras llega la publicación automática. El video
llegaba con un pie que mezclaba notas para él ("🎙 …", "🎬 Video del día…", "Texto para pegar") con la descripción, y
así se copió entero en las redes. Pidió: "el video en uno, en otro la descripción y los hashtags listos".

**Decisión.** Por cada video, dos mensajes de Telegram en orden: primero el video **sin pie**; después uno con solo la
descripción y los hashtags (el `.txt` de la pieza en la fila de voz, o la descripción del guion en la oficina), sin
títulos, emojis de aviso ni notas. Los avisos para Johan (frases largas, versión nueva, en qué red quedó el borrador)
van en el resumen de siempre, nunca en esos dos. Si el video no llega, la descripción se manda igual y el fallo se
avisa; los dos envíos se intentan hasta 3 veces. Un texto de más de 4000 caracteres se parte en varios mensajes
(`postToTelegram`). El reel de Lion y la oveja sube a versión 2 para que también le llegue así.

## ADR-049: el cierre de los reels de citas regala los 3 mensajes (26 dic 2026)

**Contexto.** Los reels de Lion no tenían comentarios. En el estudio de referentes, el video que regalaba algo concreto
(una tabla) tuvo más comentarios que los otros nueve juntos. Johan aprobó cambiar el cierre.

**Decisión.** El cierre de la descripción del video del día (`ficha.cta`) y de los reels de citas en `contenido/voz`
(citas 9 p. m., Año Nuevo, tiza, la oveja) pasa a: "Comenta GUÍA y te mando los 3 mensajes que uso para que no te dejen
plantado en una cita". La silla vacía no cambia porque su descripción ya trae los 3 mensajes. El regalo existe y está
listo en `contenido/regalos/`: el texto de WhatsApp en primera persona y la lámina 06 del carrusel. Lo manda Johan
después de la primera pregunta del embudo. La voz de los videos no cambia (frase muy larga para hablarla).

**Guardas.** Una prueba falla si lo que Jarvis manda para pegar empieza con 🎙 o 🎬 o trae notas para Johan, y otra
revisa que los reels de citas cierren con el regalo y que el regalo traiga los 3 mensajes, sin precio ni oferta.

## ADR-050: el reel "El día 1 con tu ayudante", dibujado en Node (26 dic 2026)

**Contexto.** Johan pidió ver si un perfil de ventas servía de modelo. De sus diez reels mirados, los animados tenían 5,
6 y 22 "me gusta": el de 22 mostraba qué pasa el primer día de un cliente. La muestra es pequeña, pero apunta a que pesa
más el tema que el dibujo. Johan aprobó hacer la versión de Lion.

**Decisión.**
1. `tools/dia1/`: 39,4 s, diez escenas. Abre con el oficio y el problema (uñas a medias, WhatsApp sonando), sigue con tres
   pasos (conectar, enseñar, probar) y muestra la primera cita anotada. Historia, dibujos, textos y música son propios.
2. Se dibuja con `@napi-rs/canvas` en vez de `skia-python`: mismo motor, un lenguaje menos que instalar. No entra a
   `package.json` porque solo se usa para armar el video.
3. El video dice "ayudante", no "agente" ni "IA", como pide el estudio del cliente de citas. Promete solo lo que el agente
   ya hace: contestar, ofrecer horas, anotar la cita y pasarle al dueño lo que no sabe. Sin precio ni oferta.
4. La descripción cierra con el regalo del ADR-049. Va a la fila de voz con `.prueba` MANUAL: lo sube Johan.

**Para recordarlo:** "muestra el primer día y se quita el miedo".

## ADR-051: el reel "A mano vs con ayudante", con la misma herramienta del día 1 (26 dic 2026)

**Contexto.** Johan mandó un reel de Jorge Veramendi (dueños de agencias, 25 ago 2026, 94 "me gusta"). Lo útil: el
contraste "a mano contra con IA", la pregunta "¿Me equivoco?" a mitad del video y los textos de neón sobre fondo oscuro.
Johan pidió el guion y luego generar el video.

**Decisión.**
1. `tools/amano/`: 50,3 s, trece escenas. Reusa el dibujo de `tools/dia1` (lib y personajes); solo trae guion, escenas,
   sonido y armado. Primero el día a mano (huecos en la agenda, contesta tres horas tarde, la clienta se va), luego
   "¿Me equivoco?" y el mismo día con el ayudante (responde de noche, ofrece dos horas, anota, recuerda, pasa lo raro).
2. Dice "ayudante", no "agente" ni "IA" (ADR-050). El único número es el del informe del estudio de pilates
   (`pruebaSocial.js`: 96 mensajes en 7 días). Sin precio ni oferta; "pocos negocios a la vez" no promete cupos.
3. Cierra con "Comenta GUÍA" y la descripción con el regalo del ADR-049. Va a la fila de voz con `.prueba` MANUAL.

**Para recordarlo:** "primero el dolor a mano, después el mismo día con ayudante".

## ADR-052: una historia, una carpeta: el reel "¿A qué hora te queda bien?" usa el motor de la oveja (26 dic 2026)

**Contexto.** Johan pidió generar los videos pendientes, entre ellos esta idea del informe de ciclismo, y recibirlos por Jarvis
con voz. El motor de `tools/oveja/` tenía el guion y las escenas de la oveja adentro; copiarlo entero dejaba dos motores
para mantener.

**Decisión.**
1. El motor se parte: lo común queda en `lib`, `personajes`, `fondos`, `montaje` y `sonidos`; cada historia trae su
   `guion.py`, `escenas.py` y `audio.py`, y se escoge con `--historia carpeta`. La oveja sale idéntica (se compararon
   cuadros y audio antes y después).
2. `tools/dos-horas/`: 46,6 s, once escenas. Abre contradiciendo una costumbre ("Deja de preguntar ¿a qué hora te queda
   bien?"), muestra el enredo con un hilo de lana, entra "por dentro" (un túnel con todas las horas de la semana) y da un
   mensaje para copiar hoy: dos horas exactas. El producto sale en una sola frase.
3. "Nueve mensajes" contra "tres mensajes" son los dos chats del dibujo, uno por uno. En pantalla y en la descripción dice
   que es un ejemplo, y una prueba los cuenta. No hay ninguna cifra de estudio.
4. La voz cierra con una versión corta del regalo del ADR-049 ("te mando tres mensajes para que no te dejen plantado") y
   la descripción con la frase completa. Va a la fila de voz con `.prueba` MANUAL: lo sube Johan.

**Costo.** Unos 2 minutos de render en 4 núcleos, sin tokens de IA.

**Para recordarlo:** "no preguntes la hora: ofrece dos".

## ADR-053: los videos de Lion copian la técnica de los reels que enganchan, sin IA de video de pago (26 dic 2026)

**Contexto.** Johan mandó un reel de viralis.ai (12.318 me gusta en 4 horas) y quiso que los videos de Lion quedaran así de
bien. El estudio encontró tres técnicas: la imagen llena la pantalla y siempre se mueve, sale una sola línea corta de
subtítulo palabra por palabra, y muestran la prueba real con su fuente. Johan aprobó aplicarlas "menos la IA de
generación de video de pago".

**Decisión.**
1. **Video del día (`services/video`).** Los subtítulos pasan a un `.ass` (`subtitulosAss.js`): una línea de hasta 4
   palabras arriba del centro, letra Poppins (`assets/fuentes`, licencia OFL), la palabra que suena en blanco con un
   saltico, las ya dichas en gris suave y los números y las palabras en mayúscula (GUÍA) en el naranja de Lion. El titular
   solo sale los primeros 3 segundos. Lion pasa de 620 a 720 px y cada toma de video se acerca despacio (6 %).
2. **Prueba real.** Si una frase del guion dice un número del estudio de pilates (`pruebaSocial.pruebaEnCues`), sale una
   tarjeta 3,5 s con el número, qué contó y debajo la fuente ("informe diario del agente, 18 dic 2026" y "un estudio de
   pilates en Bogotá", sin el nombre). Si Johan deja una captura real del chat ya sin nombres ni teléfonos
   (opción `pruebaImagen` o `VIDEO_PRUEBA_IMAGEN` en el `.env`), sale la captura en su lugar.
3. **Motor 2D de los reels (`tools/oveja`).** Ya llenaba la pantalla y ya tenía subtítulos por palabra. Cambia: la frase
   baja la letra hasta 58 antes de partirse en dos líneas, las palabras ya dichas quedan en gris suave con borde fino, cada
   escena se acerca despacio (3,5 %) y hay una ayuda `fuente()` para escribir de dónde sale una prueba real.
4. Nada de IA de video de pago: todo es FFmpeg, libass, skia y fuentes gratis.

**Costo.** El video del día tarda casi lo mismo (unos 12 s por 17 s de video en 4 núcleos). Sin tokens de IA.

**Para recordarlo:** "una línea, siempre en movimiento, y la prueba con su fuente".

## ADR-054: serie "IA para tu negocio de citas", episodio 1 "Sip, ahí estaré" (28 dic 2026)

**Contexto.** Del podcast The BIG #057 salió la idea de contenido de nicho: IA "bajada al suelo" para una profesión,
contada por quien ya tocó el barro. Johan pidió armar una serie de Lion, un problema real por video (los 7 episodios están
en un Claude Doc), y luego armar el primero.

**Decisión.**
1. `tools/sip-ahi-estare/`: 43,4 s, nueve escenas, con el motor de `tools/oveja/` (ADR-052) y los dibujos de
   `tools/dos-horas/hilo.py` (Copito, burbujas, sellos). Estilo del ADR-053: una línea de subtítulo, zoom lento por escena
   y una prueba real con su `fuente()`.
2. El primer segundo ya es el problema: el chat con "sip, ahí estaré" y, a los 3 s, el bot que contesta "No entendí.
   Escribe 1 para confirmar". El último reel perdió al 73 % en los primeros 3 segundos.
3. La serie sí dice "IA" porque ese es su tema, pero el avatar del cliente de citas (agente-redes/avatar-citas.md) pide
   que la palabra salga al final: aquí aparece hasta el segundo 21, y una prueba lo revisa.
4. La prueba real es el caso del agente de citas del estudio de pilates, sin nombres. La regla de Johan "no más parches, la
   IA debe entender" es el mensaje: "No le pusimos otro botón. Le enseñamos a la IA a entender".
5. Sin precio ni oferta. Va a la fila de voz con `.prueba` MANUAL: lo sube Johan.

**Costo.** Unos 1,5 minutos de render en 4 núcleos, sin tokens de IA.

**Para recordarlo:** "la gente escribe sip: la IA entiende, el botón no".

**Versión con el gancho del kit (28 dic 2026).** Antes de mandarlo a la voz, Johan pidió pasarlo "con los mejores
ganchos". Siguiendo la regla 1 del kit (ADR-055): la voz abre con "Tu clienta dijo sí…" (4 palabras, una contradicción
que se resuelve en 2 s con "y tu bot no entendió"), Lion sale grande desde el cuadro 0 y el mensaje "sip, ahí estaré" ya
está en el celular con un visto verde que se vuelve una X roja. El resto del reel no cambia (43,4 s).

## ADR-055: el kit de videos aprobado y los reels que esperan turno (28 dic 2026)

**Contexto.** Johan aprobó probar con las herramientas, los ganchos y los guiones del 24 dic, y pidió dejarlos guardados
para los próximos videos. Estaban en una carpeta de trabajo que los agentes del repo no leen.

**Decisión.**
1. `docs/marca/kit-de-videos.md` guarda lo aprobado y `AGENTS.md` manda a leerlo antes de armar un reel.
2. `contenido/proximos/` guarda reels terminados sin meterlos en la fila de voz, porque Johan aún está subiendo otros.
   La fila solo mira `contenido/voz`. La misma prueba revisa las dos carpetas.
3. `tools/tiza` se parte en `motor.py` y una historia por archivo. Dos nuevas: `nosotros` y `plantada`.

**Ojo.** Los proyectos de terceros quedan aprobados para probar, pero no se instaló ninguno: falta revisar su código.

## ADR-056: el reel de Meta, rehecho con el kit de videos (28 dic 2026)

**Contexto.** El reel "lo que aprendí con el agente de WhatsApp de Meta" (ADR-040) era de 49 s y abría con Lion quieto
y una frase larga. Los datos del 27 dic (73,3 % de salto en 3 s) dicen que así se van casi todos. Johan pidió:
"mejorarlo con los nuevos ganchos y demás y lo envías a Jarvis".

**Decisión.**
1. `tools/reel-meta` (una historia, una carpeta) dibuja la versión 2: 30 s, 9 escenas de unos 3 s. Primer cuadro: el
   celular entra girando, la clienta pregunta y el "Agente de Meta" contesta con renglones borrosos; arriba, "¿QUÉ LE
   DIJO?" y Lion grande y sorprendido.
2. Enseña algo que sirve aunque nadie compre: 3 cosas que hay que pedirle a cualquier agente (qué respondió, qué citas
   dejó y que pase el chat cuando se complica). Cierra con "Comenta GUÍA y te mando los 3 mensajes" (regla 4 del kit).
   Se quitó el "unos 80 mensajes": el kit pide no meter cifras sin una prueba en pantalla.
3. Reemplaza los archivos de `contenido/voz/reel-meta-lion.*` y sube `reel-meta-lion.version` a 2: la fila de Oracle
   le pone la voz otra vez y Jarvis manda el video nuevo, aunque ya hubiera mandado el viejo. Si el viejo ya se publicó
   por la bandeja, la fila no lo repite.

**Para que llegue.** El servidor toma `contenido/voz` del paquete del PC: hace falta `mudar_agentvents_oracle.bat` con la
carpeta del PC en `develop`.

## ADR-051, versión 2: "A mano vs con ayudante" con el gancho del kit (28 dic 2026)

Johan pidió un gancho mejor. Siguiendo el kit (ADR-055), el video ya no abre con título y
agenda: el primer cuadro es Mila pintando, el celular vibrando con "¿Cupo hoy?" y Lion grande que sube asustado, con
"Mientras pintabas," (2 palabras). Lo demás se corre 0,88 s (función `en()` de `tools/amano/escenas.js`); queda en
51,2 s. `lion-a-mano.version` pasa a 2 para que la fila de voz lo rehaga y Jarvis lo mande con la descripción y los
hashtags nuevos.
Llega al servidor igual que el ADR-056: con `mudar_agentvents_oracle.bat` desde el PC en `develop`.

## ADR-057: "Mami, ¿jugamos?", capítulo 1 de la serie de la profe de pilates (28 dic 2026)

**Contexto.** Del perfil de Simón Pulgarín salió que lo que más se ve son personajes que vuelven, como una serie de
familia. Johan pidió llevarlo "a lo real": una profe de pilates que tiene una hija pequeña, y animarlo "con gancho y
branding emocional".

**Decisión.**
1. `tools/jugamos/`: 43,6 s, 12 escenas, con el motor 2D de `tools/dia1` (Node y `@napi-rs/canvas`). Personajes nuevos:
   Caro (coneja, profe de pilates) y la niña (conejita en pijama). Son inventados: no se parecen a la clienta real ni a su
   hija, y la alumna del chat ("Laura") también es inventada. La niña es menor: nada de nombre, cara o voz reales.
2. Gancho (regla 1 del kit): el primer cuadro ya se mueve, dice dos palabras ("Mami, ¿jugamos?") y Lion sale grande abajo.
3. Marca emocional: la espera se pone gris y fría (`gris()`, piano solo); con el ayudante vuelven el color y la música;
   cierra con un abrazo, "Él cuida tu agenda. Tú, a los tuyos." y la frase del avatar "Agenda llena sin vivir pegada al
   celular". La voz dice "ayudante", no "agente" ni "IA" (avatar-citas).
4. Lo que hace el ayudante en pantalla es lo que hace el agente de citas del estudio de pilates: revisar las clases que le
   quedan a la alumna y el cupo antes de mover la clase, y confirmarla.
5. Sin precio ni oferta. Cierra con "Comenta GUÍA y te mando los 3 mensajes" y anuncia la parte 2 (la alumna que cancela
   una hora antes). Va a `contenido/voz` con `.prueba` MANUAL: lo publica Johan.

**Ojo.** Antes de publicarlo, Johan le pide permiso a la clienta si va a decir que está inspirado en su estudio.

**Costo.** Un minuto de render en 4 núcleos, sin tokens de IA.

**Para recordarlo:** "la niña pregunta, el ayudante contesta, Caro juega".

## ADR-058: reels que mezclan 3D y 2D: "¿Cuántos dejaste en visto?" (28 dic 2026)

**Contexto.** A Johan le gustó el estilo de "La silla vacía" (ADR-045), pero todo en 3D tarda más de una hora. Escogió la
mezcla, con los ganchos nuevos del 28 dic.

**Decisión.**
1. **Reparto.** 3D en el gancho (llueven chats sobre Lion), el problema (sale de debajo del arrume) y el final (los chats
   caen en la caja de citas). 2D en el truco, la noche con el agente y el cierre.
2. **Un solo Lion.** En las tomas 2D Lion también es el 3D, sacado sin fondo (`film_transparent`), a 12 cuadros por
   segundo. Así no cambia de cara entre escenas.
3. **Motor compartido.** `historia/tomas.py` expone `correr(tomas)`; cada historia nueva es una carpeta con su guion, sus
   tomas y su `sonido_*.py`.
4. **Plan.** El guion acepta `estilo`, `titular`, `ritmo`, `leer` y `baja` (corre el subtítulo para no
   tapar algo). La regla de 3,2 s sigue: solo la toma marcada para leer llega a 3,8 s.

**El truco que enseña.** Mantener presionado el chat y ponerlo en una lista llamada "Por responder". WhatsApp Business está
pasando las etiquetas a "listas" poco a poco: la descripción avisa que en algunos celulares todavía dice "Etiqueta".

**Costo.** Unos 40 minutos en 4 núcleos, contra más de una hora todo en 3D: 177 cuadros de escena, 211 de Lion recortado y un
minuto y medio de dibujo 2D. Sin tokens de IA.

**Para que llegue.** Oracle actualiza AGentVents solo desde `develop` (`deploy/oracle/auto_actualizar.sh` de saas-bot).

**Para recordarlo:** "3D para sentir, 2D para enseñar".

## ADR-059: probar la receta nano-code2video de Nvidia con Lion (28 dic 2026)

**Contexto.** Johan vio que Nvidia (NVlabs/nanolize, Apache 2.0) publicó `nano-code2video`, "una skill para que Claude
haga videos en 3D", y pidió probarla con Lion. Tiene dos partes: la **skill** (un `SKILL.md` de 103 líneas y una guía
de 24 líneas por motor: Blender, Three.js, OpenGL, Python 2D, C++) y el **harness** (varios agentes que planean, revisan
y juzgan tomas).

**Decisión.**
1. **Solo la receta.** Del harness no se usa nada: pide Linux con Slurm, almacenamiento compartido, un nodo con 4 GPU
   CUDA, Blender 4.5 y cuentas pagas de Codex CLI y Claude Code. No corre en Oracle ni en el PC de Johan.
2. **Toma de prueba** en `tools/lion3d/nano/` siguiendo la guía de Blender al pie de la letra: `scene.py` (tabla `SHOTS`
   con tiempos, cámara, lente y gesto; cuadros calculados en un solo ciclo), `audio.py` (música y efectos sintetizados) y
   `render.sh` (un solo render y FFmpeg). Reusa el muñeco de `lionModelo.py`, así Lion es el mismo de los reels.
3. **Flujo de la receta:** hoja de 8 cuadros pequeños antes del render (24 s), se corrige y se renderiza una vez.
4. No va a `contenido/voz` ni a `contenido/proximos`: es una prueba, no un reel.

**Resultado (7 s, 3 planos: saludo, primer plano hablando, celebra con confeti).**

| | Receta nano | "La silla vacía" (ADR-045) |
|---|---|---|
| Código propio | 93 líneas en 3 archivos | ~1.175 líneas (tomas, escenario, tiza, pantallas, sonido, armado, plan) |
| Render | 168 cuadros en 18 min (~6,5 s por cuadro, 540x960, 10 muestras) | 615 cuadros, más de 1 h (~7 s por cuadro) |
| GPU / tokens al renderizar | No / no | No / no |

**Lectura.** El costo por cuadro es el mismo porque el motor es el mismo (Blender en CPU). La receta no hace los videos
más bonitos ni más rápidos de renderizar; lo que aporta es escribir una toma corta con mucho menos código y revisar 8
cuadros antes de gastar el render. Sirve para tomas 3D sueltas (un gancho de 3 a 7 s); para reels completos con voz,
subtítulos y mezcla 2D se sigue con `historia/` (ADR-045, ADR-058).

**Para recordarlo:** "una tabla, una hoja, un render".

## ADR-060: los 5 educativos pasan al formato tiza de "Llegó 30" y queda escrito lo que no se repite (29 dic 2026)

**Contexto.** En los reels de prueba de Instagram, "Llegó 30 minutos tarde" (tiza, 21,7 s) sacó 380 vistas. Los de 30 a
51 s, con título fijo al empezar, Lion quieto o frases abstractas, se quedaron entre 6 y 218. Johan pidió pasar los
guiones educativos del 28 dic a ese formato y dejar en el repo que "no se vuelven a hacer videos así".

**Decisión.**
1. **Cinco historias nuevas** en `tools/tiza/historias/`: `en_visto`, `once_noche`, `pausa`, `por_escrito` y
   `diez_minutos`, de 19,8 a 21,4 s. Mismo molde que `llego_tarde`: el dibujo se transforma sin cortes, dos líneas a mano
   arriba con una palabra de color, Lion se mueve y sale con el truco, un mensaje para copiar dentro del celular y el
   cierre "Guárdalo y mándaselo a tu socia. Comenta GUÍA".
2. **Piezas compartidas** en `historias/_comun.py` (globo de chat, doble check, luna, reloj, cierre con Lion). El guion
   bajo hace que `tiza.py` no la ofrezca como video. `motor.py` no se tocó.
3. **"Mientras pintabas" no se repite**: ya lo usa `lion-a-mano`. El de los 10 minutos entre citas abre con "Citas
   pegadas y el celular sonando".
4. **Lo que no se repite** queda en `docs/marca/kit-de-videos.md`, sección "Lo que no se vuelve a hacer", con las vistas
   de cada reel. Una prueba revisa que los 5 duren entre 18 y 25 s, que la voz de Lion quepa a 4 sílabas por segundo sin
   acelerar más de 1,35x, que abran con el gancho, que Lion salga y que estén en el kit.
5. **Cierre con regalo que ya existe**: prometen "los 3 mensajes" de `contenido/regalos/`, no una guía que no hay.

**Ojo.** "¿Cuántos dejaste en visto?" queda en dos formatos (`lion3d-en-visto` en 3D y `tiza-en-visto`): conviene
subirlos en días distintos y comparar cuántos siguen en el segundo 3.

**Costo.** Un minuto por reel en 4 núcleos, sin tarjeta gráfica y sin tokens de IA.

## ADR-061: comentarios sin perder cuando un video se vuelve viral (29 dic 2026)

**Contexto.** Johan: "si explota algún video viral, van a ser un poco de mensajes que van a tener que responder". Al
revisar el agente de comentarios (ADR del 12 dic) salieron tres huecos:
1. Un comentario cuya respuesta falló (Meta frena, token vencido) quedaba `FAILED` y `seen` lo daba por atendido:
   **nunca se reintentaba**.
2. El timbre respondía 200 a Meta y atendía en memoria: si el proceso se reiniciaba a la mitad (cada actualización de
   develop), esos comentarios se perdían, porque Meta ya no los vuelve a mandar.
3. Cada aviso arrancaba a contestar por su cuenta y con `max: 10`: 300 comentarios en un minuto eran 300 llamadas a la
   vez a Gemini y a Meta, y en un aviso con más de 10 comentarios el resto quedaba sin respuesta y sin anotar.

**Decisión.** La tabla `social.comment_reply` pasa a ser también la fila de trabajo (cola en Postgres, migración 010):
- **Persistir primero:** al llegar el aviso, los comentarios se anotan `PENDING` antes de pensar la respuesta.
- **Reclamar de forma atómica:** `tomar` es un solo `INSERT ... ON CONFLICT DO UPDATE ... WHERE ... RETURNING`: si dos
  avisos del mismo comentario llegan juntos, solo uno lo atiende (idempotencia).
- **Pocos a la vez:** `services/social/filaComentarios.js` atiende con 2 trabajadores y 1 s de respiro entre
  respuestas (`COMMENT_AGENT_CONCURRENCIA`, `COMMENT_AGENT_PAUSA_MS`). Es un *worker pool* con concurrencia limitada.
- **Reintentos con espera (backoff):** 1 min y luego 5 min. Al tercer fallo queda `DEAD` (bandeja de fallidos,
  *dead-letter queue*) y Jarvis avisa "no pude responderle a X, respóndele tú".
- **Barrido cada minuto:** retoma los `FAILED` vencidos y los `PENDING` huérfanos (de un proceso que se cayó).
- Los `FAILED` de antes: los de las últimas 24 h se reintentan; los más viejos pasan a `DEAD`.

**Por qué Postgres y no Redis aquí.** Los comentarios ya viven en `social` (Neon) y la cola necesita lo mismo que el
registro. Una sola tabla evita que la cola y el registro se contradigan. Redis entra en el receptor común de avisos
(Meta y WhatsApp) que se propuso el mismo día, si Johan lo aprueba.

**Límite conocido.** Si Meta publica la respuesta pero la llamada se corta antes de contestarnos, el reintento la
publica otra vez. Es raro y se prefiere a dejar a alguien sin respuesta.

## ADR-062: receptor de avisos en Python con PostgreSQL y Redis (29 dic 2026)

**Contexto.** Johan: "si explota algún video viral, van a ser un poco de mensajes que van a tener que responder", y
pidió dejar listo de una vez PostgreSQL, colas con Redis, FastAPI, Swagger y pruebas con cobertura. Los comentarios de Meta ya no se pierden (ADR-061). Faltaba WhatsApp: Evolution le avisa directo a la
escucha del 313 (saas-bot), y si la escucha se está reiniciando (cada actualización de develop) o se atasca, el aviso se
pierde, porque Evolution no lo guarda. Johan eligió AGentVents para el receptor (público, ordenado, con CI al 80 %).

**Decisión.** `receptor/`, un servicio FastAPI en Python, entre Evolution y la escucha:
1. **Persistir primero:** cada aviso se guarda en `social.evento_entrante` (Neon, migración 011) antes de contestar 200.
   Si Postgres no responde, contesta 503 para que Evolution reintente.
2. **Idempotencia:** clave = id del mensaje de WhatsApp (o la huella del aviso). El mismo aviso dos veces cuenta una.
3. **Cola en Redis Streams** (`lion:receptor:eventos`, grupo `entregadores`): solo el id, nunca el texto.
4. **Entregador** con 4 a la vez, reclamo atómico en Postgres, reintentos 2 s, 10 s, 1 min y 5 min, y al quinto fallo
   **bandeja de fallidos** con aviso por el cartero.
5. **Redis es la velocidad, Postgres la verdad:** si Redis se cae, un barrido cada 15 s entrega desde la libreta.
6. **Regla 18:** al entregar se borra el texto; los entregados se borran a los 3 días y a los fallidos se les borra el
   texto a los 7. `/fallidos` nunca muestra lo que escribió el cliente.
7. **Apagado por defecto:** `instalar_receptor.sh` lo monta una vez y `cambiar_webhook_313.sh receptor|directo` cambia
   la ruta de Evolution. Sin esos dos pasos, nada cambia en producción. Puertos registrados en saas-bot: 8110 y 6380.

**Por qué no en Node como el resto.** FastAPI da validación, documentación OpenAPI y async sin esfuerzo. El
receptor es pequeño, aislado y se habla por HTTP: buen lugar para Python sin mezclar lenguajes en un mismo proceso.

**Límites conocidos.** El orden se respeta salvo en reintentos (un mensaje que falló puede llegar después del
siguiente). `escucha_313.sh` de saas-bot vuelve a poner la ruta directa cada vez que se corre.

## ADR-063: el cierre de todos los videos es "Síguenos para aprender más y comenta CITAS" (29 dic 2026)

**Contexto.** Johan: "En todos los videos, CTA de que nos sigan para aprender más y comenten CITAS, de ahora en
adelante". Hasta hoy el cierre era "Comenta GUÍA".

**Decisión.**
1. **Generador del video del día.** `guion.js` cierra con "Síguenos para aprender más y comenta CITAS." y quita un
   cierre viejo con GUÍA si la IA lo escribe. La ficha de Lion (`ficha.js`), la personalidad, el revisor de marca y
   Lion (el jefe de la oficina) piden CITAS en vez de GUÍA.
2. **Agente de comentarios.** CITAS sigue el mismo camino que GUÍA (respuesta pública y privado con el enlace al 313,
   que manda el texto GUÍA, así el agente de prospectos de saas-bot no cambia). Como "citas" es palabra común, solo
   cuenta si el comentario es casi solo esa palabra o viene en MAYÚSCULAS. GUÍA sigue funcionando por los videos viejos.
3. **Reels sin publicar.** Los 5 educativos en tiza se rehicieron con el cierre nuevo y versión 2 (Jarvis los rehace y
   los vuelve a mandar con voz). En `contenido/proximos/`, `tiza-nosotros` y `tiza-plantada` también. Los demás reels
   de la fila tienen GUÍA dibujado o en 3D y no se tocaron.

**Para recordarlo:** "apunto, atiendo de a poquitos, barro lo que quedó; uno, cinco, a la bandeja".

## ADR-064: un carrusel por día, solo (29 dic 2026)

**Contexto.** Hay 3 carruseles de Lion listos desde el 24 de diciembre. Johan: "ponlos para que se suban automáticos uno
por día por favor". `metaPublisher` ya sabía subir un carrusel a Instagram, pero la bandeja (`queue.js`) maneja un archivo
por pieza y nada lo subía a una hora.

**Decisión.**
1. **Una carpeta por carrusel** en `contenido/carruseles/` y una tarea de PM2, `agentvents-carruseles`, a las 12:30 p. m.
2. **El sí va por carrusel:** solo sale la carpeta que tiene `aprobado.txt`. Es la regla 6 de AGENTS.md: publicar pide
   aprobación. Un carrusel nuevo no sale por el solo hecho de estar en la fila.
3. **Uno por día y sin repetir:** el estado queda en `data/carruseles/estado.json`, que sobrevive a las actualizaciones.
   El día se anota antes de publicar y cada red se marca apenas sale (idempotencia por red).
4. **Reintentos solo cuando es seguro:** si Meta falla al preparar las láminas, se intenta a la 1:30, 2:30 y 3:30. Si falla
   justo al publicar, no se sabe si salió: se frena y Jarvis avisa.
   *Ampliado el 29 dic:* el primero salió en Instagram y falló en Facebook porque al token le faltaba
   `pages_manage_posts`. Ese fallo es de antes de publicar, así que la red que quedó debiendo se recupera sola cuando no
   quedan carruseles nuevos: una por día, por turnos, máximo 7 vueltas. Un fallo dudoso sigue frenado.
   *Ampliado el 30 dic:* el segundo se frenó al primer fallo de las 12:30. PM2 no registra una tarea sin prenderla, así
   que cada actualización del servidor la corría un instante y gastaba un intento (3 actualizaciones más la vuelta de las
   12:30 dan los 4). Ahora `instalar_agentvents.sh` deja la marca `.registrando` y `scripts/conRegistro.js` no trabaja
   mientras exista. `autostart: false` no sirve: en PM2 7 la tarea tampoco corre a su hora. Además, cada red se anota
   antes de llamar a Meta; si la vuelta se corta ahí, esa red se frena en vez de publicarse dos veces.
5. **Facebook** recibe las fotos en una sola publicación (`attached_media`) y necesita `pages_manage_posts` en el token. **TikTok no:** su API de fotos exige verificar
   el dominio de donde baja las imágenes, así que esos se suben a mano.

**Costo.** Cero tokens de IA.

## ADR-065: reels de prueba a su hora, 3 por día (29 dic 2026)

**Contexto.** Los 6 reels de prueba del salón salieron juntos (4 minutos) y quedaron en 0 vistas. "Llegó 30" (tiza,
20 s, se mueve desde el primer cuadro) fue el mejor: 385 visualizaciones. Johan pidió publicar 3 por día de los que
quedan, como reels de prueba, y aprobó la agenda: 9 videos del 30 dic al 1 ene, a las 7 a. m., 1 p. m. y 7 p. m.

**Decisión.** `contenido/programados/plan.json` es la agenda (video, día, hora de Bogotá). `scripts/reelsProgramados.js`
corre cada 15 min de 7 a. m. a 8 p. m. (PM2 `agentvents-reels-programados`) y sube a Instagram el que ya cumplió su hora:
- Solo Instagram y solo si la pieza trae `.prueba`: nunca sale como reel normal.
- Solo lo de hoy y uno por vuelta: no salen varios juntos ni se recupera solo un día perdido (avisa).
- Se anota antes de publicar; si Meta falla al crear se reintenta (máx. 4), si falla al publicar se frena y avisa.
- Pausa: `REELS_PROGRAMADOS_AUTO=0`.

**Por qué no el ✅ de /publicar.** El ✅ publica en todas las redes de la pieza y al momento. Johan ya aprobó la agenda
completa; la tarea respeta la hora y deja las demás redes para los que mejor funcionen.

En fácil: una agenda de publicaciones. Técnico: cola programada (*scheduler*). Truco: "el cartero tiene horario".

## ADR-066: juez ciego para los guiones, el mejor de 3 o 4 versiones (29 dic 2026)

**Contexto.** De los reels de prueba del 29 dic, solo "Llegó 30" rindió (380 vistas). Los flojos arrancaban con pantalla
negra o título quieto, pasaban de 25 s, usaban frases abstractas o fechas especiales. Se veían flojos solo después de
animarlos, cuando ya se había gastado el tiempo. Johan pidió copiar el "juez ciego" de la oficina de Melisa Escobar
(página pública): el guionista escribe 3 o 4 versiones y un juez escoge la mejor antes de producir.

**Decisión.** `services/video/juezCiego.js`:
- Las versiones se anonimizan (solo letra, titular, texto, tomas y duración; sin fuente ni autor) y se barajan
  (Fisher–Yates) antes de llegar al juez, para quitar el sesgo de posición y de autor.
- El juez por defecto son reglas fijas sacadas de `docs/marca/kit-de-videos.md`: duración 18 a 22 s (tope 25 s), gancho
  de ella y no en primera persona, escena concreta y no frase abstracta, máximo 4 palabras en el primer cuadro, cierre
  CITAS, sin precio ni oferta, fecha especial solo con un problema de citas y, si trae tomas, primer cuadro en movimiento y
  ninguna escena de más de 3,5 s. Algunas reglas descalifican (veto); las demás restan puntos.
- Con `JUEZ_IA=1` (y `ALLOW_REAL_AI=1` + `GEMINI_API_KEY`) Gemini ordena las que pasaron las reglas y puede corregir la
  ganadora; la corrección solo entra si las reglas le dan igual o más puntaje. Apagado por defecto: no gasta.
- En el video del día, `escribirConJuez` (guion.js) pide `GUION_VERSIONES` versiones (4 por defecto, 1 apaga el juez).
  Con IA es UNA llamada que devuelve las 4 en JSON, no 4 llamadas. Solo la ganadora se anima.
- Si ninguna pasa (o la mejor saca menos de 60/100), Lion devuelve el video con el motivo y no se sube.
- `pnpm juez` juzga guiones escritos a mano (los reels de tiza) o reels ya armados (`--reels nombre1,nombre2`).

**Calibración.** Con los reels reales (`--reels tiza-llego-tarde,lion-9-47,la-escena,navidad-24-gorro`) el juez los
ordena igual que sus vistas: "Llegó 30" (380) gana, "9:47" (111) segundo, y "la escena" (9) y Navidad (6) quedan fuera. Es
una muestra de una sola cuenta: si un reel castigado rinde mejor, se cambia el criterio con sus números.

En fácil: un concurso con el jurado de espaldas. Técnico: *best-of-n* con evaluación a ciegas (*blind evaluation*) y
*LLM-as-a-judge* opcional. Truco: "cata a ciegas": el juez prueba el vino sin ver la etiqueta.

## ADR-067: escogedor de los 3 reels del día según lo que está pegando (30 dic 2026)

**Contexto.** La agenda de ADR-065 fija qué reel sale cada día y a qué hora. Johan pidió que, en vez de ese orden fijo,
cada día se validen las tendencias y los últimos videos, y salgan primero los que encajan con lo que está pegando,
también los de antes que siguen esperando: "este pegó hoy duro, saquemos este... Recuerda que vamos a sacar 3".

**Decisión.** `services/publisher/selectorReels.js` (PM2 `agentvents-selector-reels`, 6:40 a. m., antes del primer reel):
- **Quiénes compiten:** los reels de prueba listos en la bandeja de /publicar (con voz y `.prueba`), sin los del salón
  (`.lote`), el video del día (`.job`) ni los que ya salieron (agenda, carpeta de publicados,
  `contenido/programados/ya-publicados.json`). Los de `contenido/voz` que esperan voz solo entran si faltan listos.
- **Puntaje (0 a 100):** 45 % kit (el juez ciego de ADR-066 sobre el gancho y el guion de voz; si lo descalifica, no
  sale), 35 % tendencia (mediana del score atípico por tipo de gancho en los virales de los últimos 3 días de
  `social.viral_video` y el banco `social.hook_bank`; si hay menos de 5, 14 días; más las palabras clave en común con los
  15 virales más fuertes) y 20 % formato (vistas medianas de tus reels por formato: la captura del kit más los que la
  agenda subió hace más de 24 h, por Meta). Si falta una señal, su peso se reparte entre las otras.
- **Los 3 del día:** nunca dos del mismo gancho (familia `tiza-en-visto` = `lion3d-en-visto`), el mejor a las 9 a. m.,
  luego 1 p. m. y 7 p. m. (hasta el 30 dic el primero era a las 7 a. m.; Johan lo movió porque su público en línea,
  según la API de Instagram, es parejo de 9 a. m. a 6 p. m. y más bajo a las 7 a. m.) Manda a Jarvis qué escogió y por qué.
- **Modos (`SELECTOR_REELS`):** `avisar` solo recomienda y no toca la agenda; `aplicar` (el que eligió Johan el 30 dic, en PM2) guarda
  `data/programados/seleccion/AAAA-MM-DD.json` y `reelsProgramados.js` usa esa lista ese día en vez del plan; `apagado`.
  Una selección por día (`--rehacer` para repetir). Una fila del plan cuyo video ya salió otro día se quita.
- **Gasto:** cero IA y cero tokens. Solo lee la base y pide las vistas de tus reels a Meta (gratis).
- **Filas fijas (30 dic 2026):** una fila del plan con `"fijo": true` (por ejemplo el reel de Año Nuevo, que Johan pidió
  para el 30 dic a las 7 p. m.) sale ese día a esa hora aunque haya selección, y reemplaza al que tocaba a esa hora
  (salvo que ese ya haya salido). El escogedor deja libre esa hora y no escoge ese video ni su familia.

**Qué tan seguro es esto.** Las vistas por formato son de una sola cuenta y pocos reels. Los virales guardados vienen
sobre todo de títulos de YouTube Shorts: dicen qué tipo de gancho pega, no garantizan que un reel tuyo pegue.

En fácil: el DJ de la mañana: mira qué está sonando y escoge las 3 de tu lista que más se parecen. Técnico: *ranking* con
puntaje ponderado (*weighted scoring*). Truco: "DJ = escoge, no compone".

## ADR-068: verificador de datos antes del juez ciego (30 dic 2026)

**Contexto.** Johan vio Viralis (useviralis.com), que dice comprobar "cada dato en su fuente" antes del guion, y pidió lo
mismo para Lion, lo más simple posible. Hasta ahora `validarGuion` solo dejaba pasar los números del estudio de
pilates, y solo en el video del día. Los guiones a mano (tiza, 3D) no pasaban por nada, y frases sin cifras como "según
un estudio" o "la mayoría de clientas" pasaban siempre. Al probar con los reels de `contenido/`, el verificador marcó el
reel de la oveja (descartado) por "el doble" y "el triple" sin fuente en el guion; se buscó el estudio, se leyó el resumen
y el método (Altmann, Trafton y Hambrick, 2014) y ahora está en el banco con su fuente.

**Decisión.** `services/video/verificadorDatos.js` y el banco `contenido/datos-comprobados.json`:
- **Qué es un dato:** una frase con una cifra de 20 o más (también escrita en palabras, como la lee Lion), un %, o un
  marcador ("según", "estudio", "la mayoría", "el doble", "X de cada Y", "el algoritmo", funciones de WhatsApp Business).
  No son datos las horas, minutos de retraso y fechas de una escena, ni los conteos de una lista ("estas 3 cosas").
- **Cuándo tiene fuente:** todas sus cifras son de UN dato del banco (no se mezclan 96 de la semana con 10 del día), la
  frase trae una de sus claves y, si el dato tiene `contexto`, el guion habla de eso.
- **Video del día:** `escribirConJuez` limpia las versiones antes del juez: quita la frase sin fuente y descarta la
  versión cuyo gancho es un dato sin fuente. Si no queda ninguna, usa las plantillas. `VERIFICAR_DATOS=0` lo apaga.
- **Juez a mano (`pnpm juez`):** una versión con un dato sin fuente queda descalificada; `--sin-verificar` lo apaga.
  `juzgarCiego` solo verifica si se le pasa `verificar`, así que el escogedor de reels (ADR-067) no cambia.
- **`pnpm verificar`:** informe frase por frase (✅ con fuente, ❌ sin fuente) y `--banco` para ver lo comprobado.
- **Gasto:** cero IA y cero internet. Un dato nuevo entra cuando alguien lee la fuente y lo agrega con fecha.

**Lo que no hace (todavía).** No busca fuentes solo. La opción con IA (Gemini con búsqueda que proponga una fuente y la
deje pendiente hasta que Johan la apruebe) queda para cuando haga falta; hoy los guiones casi no traen datos nuevos.

En fácil: el profesor que revisa la tarea con el libro abierto. Técnico: *fact-checking* por reglas contra una lista
blanca (*closed-world assumption*). Truco: "sin recibo no hay dato".


## ADR-069: el receptor se prende con un interruptor en el repo (30 dic 2026)

**Contexto.** El receptor de avisos (ADR-062) quedó en `develop`, pero para usarlo había que entrar a Oracle y correr
`instalar_receptor.sh` y después `cambiar_webhook_313.sh receptor`. Johan no entra al servidor y pidió que se instale y
se prenda solo desde un PR. Además, `escucha_313.sh` de saas-bot devuelve el webhook a la ruta directa cada vez que
corre, y si el receptor se cae con el webhook apuntándole, los avisos de Evolution se pierden.

**Decisión.** Estado deseado en el repo y un vigilante que lo cumple:
- `deploy/oracle/receptor.conf` con `RECEPTOR_MODO=apagado|instalado|prendido`. Viene en `apagado`. Se cambia con un
  PR a `develop`.
- `deploy/oracle/vigilar_receptor.sh`, que `auto_actualizar.sh` de saas-bot corre en cada vuelta (cada 10 minutos):
  - `apagado`: si el webhook del 313 apunta al receptor, lo devuelve a directo; si el receptor corre, lo detiene.
  - `instalado`: corre `instalar_receptor.sh` si falta o no está en línea; el webhook queda directo.
  - `prendido`: lo mismo, más `GET /salud`. Si contesta, pone el webhook en el receptor en cada vuelta (se corrige solo
    si `escucha_313.sh` lo cambió). Si no contesta 2 vueltas seguidas, devuelve el webhook a directo, reinicia el
    receptor y avisa; cuando vuelve a contestar, lo pasa otra vez.
- Salida en líneas `AVISO:` (urgente) y `RESUMEN:` (resumen del día) que `auto_actualizar.sh` manda por el cartero o
  Jarvis. Un aviso se da una vez por cambio, no en cada vuelta.
- Estado del vigilante en `~/lion-stack/auto/estado/receptor_*` (ruta puesta, fallas seguidas, instalación fallida).

**Por qué 2 fallas y no 1.** Un reinicio normal de PM2 (por ejemplo cuando AGentVents se actualiza) puede tumbar
`/salud` unos segundos. Con 2 vueltas seguidas el peor caso son unos 20 minutos de avisos a un receptor caído; Evolution
no reintenta, así que lo que llegue en ese rato se pierde. Es el mismo riesgo que hoy tiene la escucha directa cuando se
reinicia, y mucho menor que el que el receptor quita.

**Lo que no hace.** No borra la cola ni la base al apagar: lo pendiente queda en Postgres y se entrega al volver a
prender. No cambia llaves que ya existan en el `.env` (eso lo cuida `instalar_receptor.sh`).

En fácil: un termostato. Uno marca la temperatura en la pared (el repo) y el aparato la ajusta solo, y si se daña, apaga
la calefacción. Técnico: reconciliación declarativa (*GitOps*), *healthcheck* con umbral y *rollback* automático.

**Corrección (30 dic 2026, primera instalación en Oracle).** `lion-redis` quedó reiniciándose y el receptor no instaló:
`redis.conf` se creaba con permisos 600 y Redis, que dentro del contenedor corre con su propio usuario (uid 999), no lo
podía leer. Ahora el archivo queda en 644 dentro de una carpeta 700 (solo este usuario la abre), el instalador vuelve a
crear `lion-redis` si no está en `running`, lo detiene si igual no arranca, y espera hasta 30 s por `/salud`. El vigilante
reintenta la instalación mientras siga sin contestar después de una falla, avisa cuando se recupera, y el aviso de falla
trae la última línea del instalador. Pruebas del instalador con Docker simulado en `test/deploy/instalarReceptor.test.js`.

## ADR-070: reels de prueba ganadores, sin perder sus vistas (30 dic 2026)

**Contexto.** La agenda (ADR-065) y el escogedor (ADR-067) suben 3 reels de prueba al día. Los que pegan (113 a 221
vistas en la captura del 30 dic) solo los vio gente que no sigue la cuenta. Johan pidió que los agentes guarden los
mejores y los pasen a reel normal "para no perder visitas", y que también salgan en las demás redes. Luego sumó que
cada ganador dé videos nuevos.

**Lo que dice Meta.** `trial_params.graduation_strategy` acepta `MANUAL` ("the trial reel can be manually graduated in
the native app") o `SS_PERFORMANCE` (Instagram lo gradúa solo si le va bien). No hay llamada de la API para graduar uno
`MANUAL`: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media.
Subirlo de nuevo como reel normal empezaría en cero vistas, que es justo lo que Johan quiere evitar.

**Decisión.** `services/publisher/ganadores.js`, tarea `agentvents-ganadores` a las 8:30 p. m.:
- Toma los reels de prueba con id de Instagram (estado de la agenda y `.hecho` de la carpeta de publicados), mide los
  que tienen entre 48 h y 14 días y guarda en `data/programados/ganadores.json` los que llegan a 100 vistas.
- Vara fija de 100 vistas: en la captura los que pegaron quedaron entre 113 y 221 y el resto en 58 o menos. Una vara
  relativa (veces la mediana) no sirve todavía: la mediana de la cuenta es de una cifra. Se cambia con
  `GANADORES_MIN_VISTAS` cuando haya más números.
- Modos `apagado` (por defecto) | `avisar` | `publicar`. Avisar manda a Jarvis la lista para compartirlos con los
  seguidores desde la app. Publicar además sube el maestro una vez por red a `GANADORES_REDES` (tiktok y youtube por
  defecto: borrador y privado, nadie los ve). Reusa `publishQueued`: el maestro vuelve a la bandeja con un `.hecho` que
  ya trae Instagram, así nunca se sube dos veces allá. Uno por noche.
- Solo suben a otras redes los que cierran con CITAS (regla del 29 dic). Los que dicen GUÍA se avisan una vez; el
  agente de comentarios sigue respondiendo GUÍA, así que compartirlos en Instagram no rompe nada.
- `GANADORES_SEMILLA=1`: `videoDelDia` usa al ganador con más vistas como su "viral" (gancho y escena, sin copiar
  palabras) en vez de buscar virales, hasta 3 videos por ganador. El guion pasa por el juez ciego y el verificador; el
  video queda en la bandeja como reel de prueba `MANUAL`.
- `REELS_PRUEBA_GRADUACION=SS_PERFORMANCE`: la agenda sube sus reels en el modo en que Instagram gradúa solo a los que
  van bien. `publishQueued` solo cambia la graduación de un reel que ya es de prueba.

**Lo que no hace.** No toca la agenda, la selección del día ni el escogedor. No mide reels subidos a mano desde la app
(no tienen id aquí), por ejemplo contenido que no es de Lion.

**Prender.** Cada interruptor publica o avisa algo distinto, así que se prende solo con el sí de Johan, en
`deploy/oracle/ecosystem.oracle.config.js` (como `SELECTOR_REELS`). El 30 dic Johan dijo sí al aviso: la tarea corre con
`GANADORES_REELS=avisar`. Publicar en otras redes, la semilla y `SS_PERFORMANCE` siguen apagados.

En fácil: la vara del salto alto. El que la pasa entra a la lista de ganadores, y la vara no cambia según el día.
Técnico: *job* nocturno con umbral fijo (*threshold*), ventana de medición e idempotencia por red.


**Ampliación (31 dic 2026): "yo te confirmo, subí tal reel".** Johan pidió que, cuando él diga qué reel subió, ese
reel vaya al resto de redes. `confirmarSubido` en `ganadores.js` (y `pnpm ganadores -- --subi "<nombre o gancho>"`) lo
busca entre los reels de prueba publicados, lo anota como ganador confirmado por él y lo sube con el mismo
`publicarEnOtrasRedes`: una vez por red, solo si cierra con CITAS, sin mirar la meta de vistas ni el modo. Si hay más de
un reel que coincide, pregunta cuál en vez de adivinar. Truco: "tú dices cuál, yo lo reparto".

## ADR-071: informe Kaizen de los reels, registro de experimentos y video del día sin repetir (30 dic 2026)

**Contexto.** Johan pidió validar con números por qué los reels de prueba pegan o no, qué cambiar, qué técnicas de los
virales probar y llevar la cuenta de cuáles sirven. Lo que se vio el 30 dic: los reels de prueba quedan en dos grupos,
los que Instagram casi no mostró y los que llegaron al primer lote de gente que no te sigue (del que casi ninguno pasó).
El mismo reel subido dos veces sacó el triple de vistas en una que en otra: con solo vistas no se puede decir cuál ganó.
Las versiones repetidas del tutorial del video del día casi no se repartieron: el video del día sacaba el mismo tutorial
cada vez que tocaba la etapa TOFU, y la búsqueda de virales no corría porque el `.env` de Oracle no tenía
`VIDEO_BUSQUEDAS`. El recolector guardaba `skip_rate` siempre en null. (Las cifras exactas viven solo en el servidor,
ADR-072.)

**Decisión.**
- El conector de Instagram pide `reels_skip_rate` (Meta la agregó en dic 2025 y la marca "en desarrollo"); si la
  rechaza, reintenta sin ella. Se guarda como fracción. Nuevos: `fetchMediaInsights` (un reel por id, para los de prueba)
  y `fetchAudiencia` (`online_followers` y `follows_and_unfollows` con `follow_type`).
- `services/social/diagnosticoReels.js`: embudo por etapas (reparto, gancho, historia, señal), tasas por vista contra
  referencias públicas (Socialinsider 2026: 65,5 % de salto en cuentas de 1.000 a 5.000; Dash Social 2025: 0,46 %
  compartidos y 0,22 % guardados por vista), factor de ruido sacado de duplicados (mínimo 1,5, por defecto 2) y
  probabilidad de Poisson de ver al menos un comentario.
- `services/social/registroExperimentos.js` y el registro de experimentos: cada técnica con hipótesis,
  probabilidad antes de probar, evidencia, si acerca a un cliente, control y prueba. Veredicto con medianas y al menos 2
  reels por lado; en conteos la razón tiene que pasar el ruido, en tasas 10 puntos.
- `services/social/informeKaizen.js` y `pnpm kaizen`: el informe del día. Hoy con capturas (`--capturas`); en Oracle,
  con la base y la API, para que lo mande Jarvis.
- `guion.js`: 4 tutoriales reales de WhatsApp Business (los del banco de datos comprobados) que se turnan por día, cada
  uno con su escena de primer cuadro y una frase en primera persona, que es lo que pide la ficha de Lion (antes Lion lo
  devolvía y el juez le daba 100/100).
- `videoDelDia.js`: sin palabras de búsqueda usa las del nicho y lo avisa.

**Lo que no hace.** No publica ni comparte nada (eso sigue con el ✅ de Johan). No lee la curva de retención por segundo
ni los seguidores que dejó un reel: la API no los da para reels; se leen en la app.

**Dudas abiertas.** La zona horaria de las horas de `online_followers` no está en la documentación de Meta: por defecto
se toma la del Pacífico (UTC-8) y se cambia con `IG_HORA_EN_LINEA_ZONA`. Las referencias son de otras cuentas: sirven de
regla, no de promesa.

En fácil: la libreta del laboratorio y el médico que revisa cada reel por partes. Técnico: embudo de retención por
etapas, A/B pequeño con umbral de ruido y registro de experimentos versionado. Truco: "sin dos de cada lado no hay
veredicto".

## ADR-072: qué formato gana, con probabilidad, y las cifras fuera del repo público (31 dic 2026)

**Contexto.** Johan pidió (30 dic) seguir probando formatos todos los días y llegar a un porcentaje que diga cuál pega
más: 2 reels del formato más firme y 1 nuevo por día. También pidió ver el alcance que siguen teniendo los reels de
prueba y los normales, y que los informes con sus cifras solo los vea él (el repo es público).

**Decisión.**
- `services/social/formatos.js`: agrupa los reels de prueba de 2 días o más por formato (tiza, lion3d, lion, otro) y
  calcula P(nuevo > firme) sobre el logaritmo de las vistas, con la desviación estándar agrupada de los propios datos
  (entre 0,3 y 1,2; 0,6 sin datos) y una normal. Reglas fijadas antes de mirar: gana con 90 % y al menos 3 reels, sale
  con 20 %, empate con 5 reels. Dice qué mandar mañana.
- El informe Kaizen corre en el servidor a las 8:45 p. m. (después de los ganadores): mide en vivo los reels de prueba de
  la agenda por su id y las últimas 15 publicaciones normales (una llamada por reel, nada se guarda en la base), y lo
  manda por Jarvis. `salon/metricas.js` pide también `reels_skip_rate`.
- Las cifras de Johan no van al repo: el registro de experimentos pasa a `data/kaizen/registro.json` y los informes a
  `data/informes/kaizen-AAAA-MM-DD.txt` (los dos en `.gitignore`); los de más de 30 días se borran. En el repo queda
  `contenido/experimentos/registro.ejemplo.json`, solo con las técnicas. Se quitaron las cifras que había agregado el
  ADR-071 al README, al kit y a las pruebas.

**Por qué en logaritmo.** Las vistas crecen por multiplicación (un reel que gusta se muestra al doble de gente, y así),
así que un reel de 1.000 vistas no debe pesar 10 veces más que uno de 100 al sacar el promedio.

**Lo que no hace.** No cambia el escogedor (lo hace su propia tarea) ni publica nada. Con 3 reels por formato la
probabilidad todavía se mueve mucho: por eso las reglas piden al menos 3 y como mucho 5.

En fácil: "2 de lo seguro y 1 de lo nuevo; 90 gana, 20 sale". Técnico: prueba A/B secuencial bayesiana aproximada
sobre log-vistas, con reglas de parada fijadas antes.

**Ampliación (31 dic 2026): el "1 nuevo" sale de lo que Johan escogió.** Johan pidió que las pruebas sigan con lo que
ya había dicho que le gustaba (las series, los videos que vio hasta el final). Ahora:
- `formatoDe` reconoce tres formatos más por el comienzo del nombre del archivo: `serie-` (o `-parte-N` en el nombre),
  `dentro-` ("¿Qué pasa por dentro?", estilo Viralis) y `bucle-` (el bucle del agente caja por caja, estilo Fede
  Caballero). Así cada uno se mide aparte y no se mezcla con "otro".
- Cuando no hay un formato en prueba, el plan de mañana nombra la primera idea de esa fila que todavía no tiene reels
  (`IDEAS_NUEVAS` en `formatos.js`): primero la serie, después "por dentro", después el bucle.
- El registro de experimentos suma los nuevos del ejemplo (E10 por dentro, E11 bucle, E12 ganchos de oficio que los
  dueños guardan) al registro del servidor sin tocar los que ya tienen números.
Truco: "la fila de ideas: serie, por dentro, bucle".
