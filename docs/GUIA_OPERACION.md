# Guía de operación — agente de redes y ventas

> Guía detallada para operar el agente (comandos, tareas programadas y cada función, en orden de llegada). La presentación del proyecto está en el [README](../README.md) ([español](../README.es.md)).


Agente en Node.js (con un receptor de avisos en Python) que trabaja para Lion Platform en dos frentes:

- **Redes:** sigue cuentas propias y de la competencia (Instagram y YouTube), guarda una foto diaria de sus métricas y detecta qué publicaciones funcionan comparando cada una contra la mediana de su propia cuenta.
- **Ventas:** lee el embudo de prospectos de Lion Platform y genera el resumen de canales, las acciones de mejora del embudo y un diagnóstico de ventas con Gemini. También crea prospectos y publica en Facebook e Instagram.

- **Avisos de WhatsApp sin perder ninguno:** el [receptor en Python](../receptor/README.md) (FastAPI + PostgreSQL + Redis) guarda cada aviso antes de contestar, lo encola y lo entrega con reintentos y bandeja de fallidos, para que un video viral no haga perder mensajes (ADR-062).

Es **multi-tenant**: cada servicio se entrega solo a los tenants que tienen la licencia correspondiente en Lion Platform (`SOCIAL` para redes, `CRM` para ventas). Lion Platform es la única fuente de verdad de licencias; si no responde, el agente no entrega servicio a nadie (falla cerrado).

> Este repo nació como el agente de HubSpot del hackathon "Agents, Everywhere". HubSpot y Slack se retiraron en la v2.0; lo reutilizable (Gemini, Telegram, publicación en Meta, cliente de Lion Platform, modo aprobación) se conservó.

## Cómo encaja en el ecosistema

| Repo | Rol |
|---|---|
| `lion-platform-api` | Centro: tenants, usuarios, **licencias por producto**, prospectos |
| `lion-platform-web` | Tablero (aquí irá la pestaña "Redes") |
| `saas-bot` | Bots de WhatsApp |
| **este repo** | Agente de redes y ventas |

Los datos de redes viven en el esquema `social` de la misma base Neon del CRM. El agente escribe ahí; el CRM solo los lee para pintar las gráficas.

## Qué puede hacer

| Intención | Qué hace | ¿Pide aprobación? | Licencia |
|---|---|---|---|
| `informe_redes` | Seguidores, ganadores propios y de la competencia | No | SOCIAL |
| `generar_informe` | Diagnóstico de ventas del embudo con Gemini | No | — (cuenta propia) |
| `informe_marketing` | Prospectos nuevos por canal, últimos 7 días | No | — (cuenta propia) |
| `acciones_embudo` | Seguimientos vencidos, estancados, pagos atrasados, pedir reseña | No | — (cuenta propia) |
| `crear_prospecto` | Crea un prospecto en Lion Platform | Sí | — (cuenta propia) |
| `publicar_post` | Publica en Facebook o Instagram (foto o carrusel) | Sí | — (cuenta propia) |

Las intenciones de ventas operan hoy sobre la cuenta con la que el agente entra a Lion Platform (la tuya). Servirlas por cliente es parte de la fase 6 (ver `docs/requirements.md`).

## Uso rápido

```bash
pnpm install
cp .env.example .env          # completar credenciales
pnpm migrate                  # crea/actualiza el esquema social
pnpm add-account -- --tenant 1 --red instagram --usuario rutadeviajelion
pnpm add-account -- --tenant 1 --red youtube --usuario @competidor --competencia
pnpm collect                  # recolección (normalmente la corre GitHub Actions)
node scripts/runAgent.js "dame el informe de redes de esta semana"
node scripts/runAgent.js "crea un prospecto Heladería Mundo, 3001234567, llegó por instagram"
```

`--auto` en `runAgent.js` activa el modo autónomo solo para esa ejecución.

## Informes programados (en el PC)

Lion Platform corre en el PC (`localhost:8081`), así que los informes del CRM se
programan ahí con PM2, en el `ecosystem.config.js` de saas-bot (nunca a mano):

| App de PM2 | Cuándo (Bogotá) | Qué manda a Telegram |
|---|---|---|
| `agentvents-seguimientos` | Lunes a sábado 06:00 | Seguimientos vencidos, estancados, pagos atrasados, pedir reseña + **plan de ventas del día**: seguimientos y **10 negocios nuevos** con su mensaje (técnica *preguntar antes del precio* y la regla de **llegar siempre a un acuerdo** (qué sigue y cuándo)) y enlace wa.me para enviarlo desde el celular |
| `agentvents-ventas` | Lunes 08:10 | Diagnóstico de ventas del embudo |
| `agentvents-marketing` | Lunes 08:20 | Prospectos nuevos por canal |

A mano: `node scripts/runScheduledReport.js seguimientos|ventas|marketing`.

### Chats de WhatsApp → Lion Platform

Una tarea programada de Claude lee los chats de clientes en el WhatsApp Web de Johan (su Chrome, sin programas
no oficiales vinculados al número) y deja un JSON en `data/chats_entrantes/` (git lo ignora). La app de PM2
`agentvents-importar-chats` corre `scripts/importWhatsappChats.js` cada 15 minutos: crea o actualiza cada
prospecto por teléfono (sin duplicar), guarda los mensajes y el próximo seguimiento, mueve el archivo a
`procesados/` y avisa por Telegram. Formato en `services/whatsappChatImporter.js`.

## Videos virales y video diario (dic 2026)

**Buscar virales del nicho, gratis** (ADR-013). Por defecto lee YouTube Shorts con la API oficial y la `YOUTUBE_API_KEY` del `.env` (no cuesta plata, solo cuota diaria):

```bash
pnpm virales -- --tenant 1 --buscar "agendar citas whatsapp,clientes que no llegan a la cita" --hashtag pilates --top 5
YOUTUBE_VIRALES=simulado pnpm virales -- --tenant 1 --buscar "agendar citas" --top 5   # sin red, datos de prueba
```

**Reels de Instagram, gratis** (ADR-014): dale cuentas Business o Creator de referencia y trae sus reels con vistas, likes y comentarios, comparados contra lo normal de cada cuenta. Usa el token de Instagram del `.env`:

```bash
pnpm virales -- --tenant 1 --fuente instagram --cuentas curiosfer,darnellcaseoficial --top 5
IG_VIRALES=simulado pnpm virales -- --tenant 1 --fuente instagram --cuentas estudio_pilates_demo   # sin red
```

Para mirar a mano, también gratis: TikTok Creative Center (tendencias por país, con cuenta gratis de TikTok for Business) y la Biblioteca de anuncios de Meta (anuncios activos de la competencia).

TikTok con Apify sigue disponible y es de pago (ADR-009): `--fuente tiktok`; para probar con datos falsos:

```bash
TIKTOK_SOURCE=simulado pnpm virales -- --tenant 1 --fuente tiktok --buscar "agendar citas" --hashtag pilates --top 5
```

Devuelve los videos que sacan 2× o más su normal, con vistas, likes, guardados, y una explicación: gancho, tema, formato y cómo adaptarlo a tu negocio. `--telegram` lo manda a Telegram. Con YouTube (o con Apify aprobado: `TIKTOK_SOURCE=apify`, `TIKTOK_APIFY_APROBADO=1`) usa datos reales y guarda los ganadores en `social.viral_video` con su plataforma.

**Armar el video del día** (ADR-010). Necesita FFmpeg en el PC:

```bash
pnpm video -- --tenant 1 --carpeta "D:/Viajes" --titular "¿Cuántas citas pierdes por contestar tarde?" --texto "Si contestas el WhatsApp a las 9 de la noche, ese cliente ya agendó con otro." --sin-base
pnpm video -- --tenant 1 --carpeta "D:/Viajes" --titular "..." --voz grabada --audio mi_voz.m4a
```

**Formato:** con `--formato auto` (por defecto) el lunes sale el video con tu avatar (`--avatar mi_avatar.mp4`, ya con tu voz) y los demás días habla el león de Lion encima de tus tomas. También puedes forzar `--formato personaje`, `avatar` o `viajes` (sin personaje), y cambiar el día con `--dia-avatar jueves`. Si es lunes y no hay avatar, sale el león y te avisa.

Deja el `.mp4` vertical en `data/videos/AAAA-MM-DD_titular.mp4`.

**El video del día termina en tu bandeja de Jarvis** (`/publicar`): con ✅ sale como reel en Instagram y video en Facebook, y queda registrado para el analista. `--sin-bandeja` lo deja solo en `data/videos/`. Cambia de toma cada 3 segundos (`VIDEO_SEGUNDOS_TOMA`). Sale muy colorido: saturación 1,5 en cada toma (`VIDEO_SATURACION`, 1 = como viene). Los guiones usan los números reales del estudio de pilates (96 mensajes en 15 chats en una semana), sin su nombre ni teléfonos.

**Analista semanal:**

```bash
pnpm analista -- --tenant 1 --telegram
```

Te dice qué video ganó y cuál perdió (por chats con GUÍA y prospectos nuevos en las 48 h siguientes, no solo por vistas) y te propone los 7 videos de la semana siguiente. En el servidor de Oracle corre solo cada lunes a las 7:30 (`agentvents-analista`) y manda el resumen a Jarvis.

Si subes el video a mano como borrador (sin el ✅ de la bandeja), el analista lo enlaza solo con el primer reel tuyo que salió en las 72 h siguientes a armarlo. Si el recolector no trae métricas de tu Instagram desde hace 2 días o más, el resumen lo avisa.

**¿Siguen vivas las llaves de las redes?**

```bash
pnpm revisar-llaves
```

Le pregunta a Instagram y a YouTube "¿quién soy?" con las llaves del `.env` y dice ✅ o ❌ con el motivo (por ejemplo, token de Meta vencido, código 190). Nunca muestra las llaves. El instalador de Oracle lo corre al final.

Si Instagram responde, también revisa, **sin publicar nada**, lo que necesita el reparto (ADR-017): si el token puede
publicar reels (eso mismo sirve para los reels de prueba), si la música por API (Audio API) contesta y, con `META_APP_ID`
en el `.env`, qué permisos tiene el token y cuándo vence. Si falta algo, dice cuál permiso.

**Dónde poner tu material (en el PC, dentro de AGentVents; git lo ignora):**

```
data/archivo/viajes/        videos y fotos de viajes: el fondo de los videos (carpeta por defecto)
data/archivo/yo/            videos tuyos hablando a cámara y fotos tuyas: el avatar de los lunes
data/archivo/personalidad.md  opcional: cómo eres y cómo hablas; el león habla así (si no está, usa la base)
```

**Video del día de una sola vez** (virales → guion → video):

```bash
pnpm video-del-dia -- --tenant 1 --carpeta "D:/Viajes" --buscar "agendar citas" --hashtag pilates --telegram
```

Toma el viral que más se salió de lo normal, escribe un guion propio sobre esa idea (plantilla sin IA, o Gemini con `ALLOW_REAL_AI=1`; si la IA pone cifras se usa la plantilla) y arma el video con el formato del día. Si TikTok está apagado o no hay virales, sigue con un guion base y lo avisa. Te llega a Telegram con el titular, el texto y de qué video salió la idea. La voz del león es Google Cloud Text-to-Speech: con `VIDEO_VOZ=google`, `GOOGLE_TTS_API_KEY` y `ALLOW_REAL_AI=1` en el `.env` lee el guion con la voz de la ficha de Lion, `es-US-Chirp3-HD-Orus` (se cambia con `GOOGLE_TTS_VOZ`; `ALLOW_REAL_AI=1 pnpm muestras-voz` deja una muestra de cada voz candidata). Sin eso, el video sale sin voz y el mensaje te lo dice. Otras opciones: `--tomas 4`, `--semilla 7` (mismo resultado), `--evitar archivo1,archivo2`, `--salida`, `--telegram`. **Nunca publica**: el video queda esperando tu aprobación.

## Virales de verdad, banco de ganchos y reparto a todas las redes (19 dic 2026)

**Virales de verdad (ADR-016).** El buscador compara cada video contra los OTROS videos recientes de su propio creador.
Así una cuenta pequeña que sacó 10× su normal aparece como viral, y una cuenta grande con muchas vistas pero en su
normal no. El mensaje dice contra qué se comparó ("lo normal de su cuenta, 380 vistas en 18 videos").

**Banco de ganchos (ADR-016).** Guarda el gancho de cada video medido (título del Short o primera línea del reel), su
tipo (POV, error común, secreto, lista, pregunta...) y si quedó validado (2× o más de su creador). El video del día usa
el tipo que más gana en el titular, dicho con las palabras de Lion.

```bash
pnpm ganchos -- --tenant 1 --grandes melisaescobarta,vilmanunez --competencia cuenta1 --buscar "agendar citas whatsapp" --telegram
IG_VIRALES=simulado YOUTUBE_VIRALES=simulado pnpm ganchos -- --tenant 1 --grandes estudio_pilates_demo --buscar "citas"   # sin red
```

**Reparto del video maestro (ADR-017).** El video que arma el agente no trae marca de agua ni música de ninguna red. Con
tu ✅ en Jarvis el mismo archivo va a:

| Red | Cómo llega | Qué haces tú |
|---|---|---|
| TikTok | Borrador en tu bandeja de TikTok | Le pones la música de TikTok y lo publicas |
| Instagram | Reel (con música de Instagram si pones `IG_AUDIO_BUSCAR`) | Nada |
| YouTube | Short privado (con canción libre de derechos si pones `YOUTUBE_MUSICA`) | Lo pasas a público en Studio |
| Facebook | Video | Nada |

Así cada red solo ve su propia música y nunca se sube un video bajado de otra red. Si una red falla, el reintento no
vuelve a publicar en las que ya salió. TikTok se conecta una vez:

```bash
pnpm tiktok-autorizar                     # imprime el enlace; entras con tu TikTok y aceptas
pnpm tiktok-autorizar -- --code EL_CODIGO # imprime TIKTOK_REFRESH_TOKEN para tu .env
```

Antes, en developers.tiktok.com tu app necesita Content Posting API con `video.upload` aprobado y `TIKTOK_REDIRECT_URI`
registrada. YouTube usa las llaves del agente de comentarios; para que el video del día suba ahí, `YOUTUBE_SUBIR=1`.

**Reels de prueba (ADR-017).** Cuando un video tuyo rinde 2× o más de tu normal, saca 2 versiones con otro gancho en
los primeros 3 segundos y las deja en Jarvis como reels de prueba (solo los ven quienes no te siguen):

```bash
pnpm reels-de-prueba -- --tenant 1 --telegram                       # MANUAL: tú decides en Instagram cuál pasa
pnpm reels-de-prueba -- --tenant 1 --graduacion SS_PERFORMANCE      # Instagram lo pasa solo si va bien
```

Después de bajar estos cambios: `pnpm migrate` (crea `social.hook_bank` y las columnas nuevas de `social.video_job`).

## Salón de pruebas de Instagram (20 dic 2026, ADR-028)

**En fácil:** el salón toma tu último video de Lion y saca varias versiones del MISMO video. Primero cambia solo cómo se
ve (los 6 estilos: vector, cómic, pizarra, pixel, chat de WhatsApp y solo texto, con el mismo gancho). Cuando un estilo
gana, cambia solo la frase de los primeros 3 segundos (5 ganchos). Todas llegan a `/publicar` de Jarvis como **una
sola tarjeta**: con ✅ salen todas como reels de prueba (solo las ve gente que no te sigue); con ❌ se descartan. A las
72 horas te llega por Telegram cuál ganó.

| Paso | Quién | Cuándo |
|---|---|---|
| Armar el lote y mandarte un mosaico de 8 s con todas las versiones | el salón | cada 3 días, si no hay otro lote en curso |
| Aprobar el lote | **tú**, un ✅ en `/publicar` | cuando quieras |
| Subirlas como reels de prueba | el salón | máx. 15 min después de tu ✅ |
| Medir y decir el ganador | el salón | 72 h después de subirlas |
| Armar la ronda de ganchos con el estilo ganador | el salón | en la siguiente vuelta |

```bash
pnpm salon -- --tenant 1                                   # la vuelta automática (la corre PM2 cada 15 min)
pnpm salon -- armar --tenant 1 --ronda estilos --forzar    # un lote ya, a mano
pnpm salon -- armar --tenant 1 --ronda ganchos --estilo comic
```

Necesita FFmpeg en el equipo donde corre (el servidor ya lo tiene para la oficina) y `pnpm migrate` (migración 009).
Ajustes en `.env`: `SALON_AUTO`, `SALON_CADA_DIAS`, `SALON_HORAS_MEDIR`, `SALON_MIN_VISTAS`, `SALON_GRADUACION`.

## Lecciones del primer video y embudo de 3 etapas (21 dic 2026, ADR-030)

El cuaderno de la oficina está en `services/video/lecciones.js`. Cuando un video sale y miramos sus números, ahí se
anota qué pasó y qué cambiar; el guionista, Lion y el salón lo leen en cada corrida.

- **Primer video:** 187 vistas, 7 s de promedio, 100 % pasó de largo, 45 s de duración. De los que se quedaron, la
  mitad dio me gusta y la mitad lo guardó.
- **Lo que cambia (hipótesis hasta que el salón lo confirme):** gancho sobre el dolor del que mira, Lion saltando desde
  el segundo 0, 15 a 20 s y el mismo fondo de mensaje.
- **Embudo:** TOFU (atraer con tutoriales y tips), MOFU (los problemas y errores del dueño y cómo se resuelven) y BOFU
  (el agente en acción y casos reales). Cada video sale etiquetado con su etapa, la oficina rota las tres y nunca pasan
  3 videos seguidos sin tutorial. Truco: Top, Middle y Bottom Of the FUnnel (arriba, mitad y abajo del embudo).
- **CRM:** la jornada deja el primer video con sus números en el registro de videos de Lion Platform, una sola vez.
- **Perfil:** la propuesta de bio para tus redes está en `docs/perfil-redes.md` (texto para pegar; nada se cambia solo).
- **Estrategia de contenido (6 prompts de viralcoach, 21 dic 2026):** auditoría del perfil, 4 pilares, guion de reel de alcance, embudo GUÍA, protocolo de 20 minutos y métrica de la semana en `docs/marca/prompts-viralcoach.md`.

## Disección de videos y mejores horarios (23 dic 2026, ADR-036)

**En fácil:** le das un video y lo ve en cámara lenta con una libreta. Primero lo **mide** sin IA (cuánto dura, en qué
segundo cambia la imagen, cuándo empieza a sonar) y saca fotos del segundo 0, 1, 3 y de cada cambio de toma. Después,
con la IA prendida, **Gemini mira el video completo con su audio** y escribe cómo se hizo: gancho, tramos, texto en
pantalla, voz y música, ganchos de mitad de video, cierre y 3 pasos para hacerlo con Lion. Al final lo **compara** con
lo que ya aprendimos (15 a 20 s, gancho en los primeros 3 s). Truco: "medir, mirar, comparar".

```bash
pnpm disecciona -- --archivo data/referentes/reel.mp4                 # gratis: solo FFmpeg
ALLOW_REAL_AI=1 pnpm disecciona -- --archivo data/referentes/reel.mp4 # + Gemini mira cómo se hizo
ALLOW_REAL_AI=1 pnpm disecciona -- --youtube https://www.youtube.com/shorts/XXXX   # Gemini abre el Short directo
pnpm disecciona -- --horarios --tenant 1 --telegram                    # tus mejores horas para publicar
```

Deja `diseccion.md`, `diseccion.json` y los cuadros en `data/disecciones/<nombre>/`. Nunca publica nada.

**De dónde sale el video (solo vías oficiales, regla 3):** un archivo tuyo (por ejemplo un reel que guardaste), el
enlace de un Short de YouTube (Gemini lo abre directo, sin bajarlo) o, más adelante, el `media_url` oficial de
Instagram para cuentas Business o Creator. TikTok queda con Apify, que es de pago y espera tu sí.

**Mejores horarios:** junta tus propios videos por franja de 2 horas y por día (hora de Bogotá) y compara las vistas
de cada uno contra lo normal de tu cuenta. Una franja con un solo video no se recomienda. La hora de los virales de
otros ya sale en `pnpm estudio-virales`.

## Videos de Lion al estilo de los reels que enganchan (26 dic 2026, ADR-053)

**En fácil:** el video del día ahora sale con UNA sola línea de subtítulo que aparece palabra por palabra (la que suena en
blanco, las ya dichas en gris, los números y GUÍA en naranja), con letra Poppins. El titular solo se ve los primeros 3
segundos, Lion sale más grande y cada toma se acerca despacio. Cuando el guion dice el dato real del estudio de pilates,
aparece una tarjeta con el número y debajo de dónde sale.

**Tu captura real:** si quieres que salga el chat de verdad en vez de la tarjeta, deja la captura ya sin nombres ni
teléfonos y pon su ruta en `VIDEO_PRUEBA_IMAGEN` del `.env`. Si el archivo no está, sale la tarjeta.

**Técnico:** `services/video/subtitulosAss.js` arma el `.ass` (un evento por palabra, alfa FF para las que faltan, tarjeta
con dibujo vectorial `\p1`); FFmpeg lo pinta con `subtitles=...:fontsdir=assets/fuentes`. En el motor 2D (`tools/oveja`)
cambian `subtitulo()` (una línea, gris suave) y `montaje.py` (zoom lento por escena), y `fuente()` escribe la fuente de una
prueba real. Sin IA de video de pago.

## Juez ciego de guiones (29 dic 2026, ADR-066)

**En fácil:** el guionista ya no escribe un solo guion: escribe 3 o 4 versiones, y un juez que no sabe cuál es cuál las
califica con las reglas del kit de videos (duración, gancho corto y de ella, escena concreta, cierre CITAS). Solo la
ganadora se anima. Si ninguna pasa, Lion devuelve el video con el motivo. Para los reels a mano: `pnpm juez -- --archivo
versiones.json`. Sin IA por defecto; `JUEZ_IA=1` suma a Gemini. `GUION_VERSIONES=1` lo apaga.

**English:** *Blind script judge.* The scriptwriter now drafts 3–4 versions per video. They are anonymized and shuffled
(Fisher–Yates) so the judge cannot see authorship or original order (no position or author bias), then scored against
rules derived from real reel performance (length, short second-person hook, concrete scene, CTA). Only the winner is
animated; if none passes, the quality gate (Lion) rejects the video. Rule-based by default (zero AI cost); an optional
Gemini LLM-as-a-judge re-ranks only the rule-passing versions and may suggest a fix that must still pass the rules.
With AI, all versions come from a single request. CLI: `pnpm juez`.

## Escogedor de los 3 reels del día (30 dic 2026, ADR-067)

**En fácil:** cada mañana a las 6:40, antes del primer reel (9 a. m.; luego 1 p. m. y 7 p. m.), un agente mira los reels listos (los de la agenda y los
de antes que siguen esperando), los pasa por el juez del kit y los compara con lo que está pegando: el tipo de gancho
que más rinde en los virales guardados de estos días y las vistas de tus reels por formato. Escoge 3, nunca dos del
mismo gancho, y manda a Jarvis cuáles y por qué. Con `SELECTOR_REELS=aplicar` (como corre en el servidor) la agenda de
ese día sale con lo escogido; con `avisar` solo recomienda. Una fila del plan con `"fijo": true` sale sí o sí a su
hora y toma ese lugar (por ejemplo el de Año Nuevo). No gasta IA. Para probar: `pnpm selector-reels -- --simular`.

**English:** *Daily reel picker.* Every morning at 6:40 a.m. (before the 9 a.m. slot; then 1 p.m. and 7 p.m.) it ranks every ready test reel,
scheduled or older, with a weighted score: 45% style-kit rules (the blind judge; disqualified reels never ship), 35%
trend fit (median outlier score of the reel's hook type among the niche virals saved in the last 3 days, plus keyword
overlap with the strongest ones) and 20% format performance (median views per format from our own reels). It picks 3
per day, never two with the same hook, and reports why. `SELECTOR_REELS=aplicar` (the server default) writes the day's
selection, which the scheduler uses instead of the fixed plan; `avisar` only recommends. A plan row with `"fijo": true` always ships at its time and takes that slot. Zero AI cost: database reads and free Meta insights.

## Verificador de datos de los guiones (30 dic 2026, ADR-068)

**En fácil:** antes de que el juez ciego escoja, un verificador lee el guion frase por frase. Si una frase trae una cifra,
un porcentaje o una frase de dato ("según un estudio", "la mayoría", "el doble"), tiene que estar en el banco
`contenido/datos-comprobados.json` con su fuente. Si no está, en el video del día la frase sale del guion, y en un guion
a mano el juez lo descalifica. Las escenas ("a las 11 de la noche") no son datos. Para revisar uno: `pnpm verificar --
--texto "..."`. Sin IA y sin internet.

**English:** *Script fact-checker.* Before the blind judge picks a version, every sentence that makes a factual claim (a
number of 20 or more, also written out in words, a percentage, or a claim marker such as "according to a study", "most
customers", "twice as many") must match an entry in a closed-world knowledge base (`contenido/datos-comprobados.json`,
each entry with source, link and verification date). Claim detection and claim matching are rule-based: all numbers in
the sentence must belong to the same entry, the sentence must contain one of its keywords, and an optional context guard
stops a generic phrase like "twice as many" from borrowing another entry's source. In the daily video, unsupported
sentences are removed before judging; in hand-written scripts the judge disqualifies them. Zero AI and zero network cost.
CLI: `pnpm verificar`.

## Reels de prueba ganadores (30 dic 2026, ADR-070)

**En fácil:** cada noche a las 8:30 un agente mide los reels de prueba que salieron hace 2 días o más y guarda en una
lista de ganadores los que pasan 100 vistas. Instagram no deja pasar un reel de prueba a reel normal por la API (solo
desde la app), así que el agente te manda la lista por Jarvis y tú lo compartes con tus seguidores en un toque, sin
perder las vistas. Todo viene apagado y se prende por partes:
- `GANADORES_REELS=avisar`: mide, guarda y avisa. `publicar`: además sube cada ganador UNA vez a TikTok (borrador) y
  YouTube (Short privado), y a Facebook si se agrega en `GANADORES_REDES`. Solo los que cierran con "comenta CITAS"; los
  que dicen GUÍA se avisan y no se suben.
- `GANADORES_SEMILLA=1`: el video del día parte del ganador con más vistas (hasta 3 videos nuevos por ganador), con el
  mismo gancho y otras palabras, y pasa por el juez ciego y el verificador como cualquier otro.
- `REELS_PRUEBA_GRADUACION=SS_PERFORMANCE`: la agenda sube los reels nuevos en el modo en que Instagram pasa solo a tus
  seguidores el que le va bien, conservando sus vistas.

**English:** *Winning trial reels.* A nightly job (8:30 p.m.) reads Instagram insights for every trial reel published
48 h to 14 days ago (media ids come from the scheduler state and the published-queue `.hecho` files) and stores the ones
at or above a fixed threshold of 100 views in `data/programados/ganadores.json`. The Instagram Graph API can create
trial reels (`trial_params`) but cannot graduate a `MANUAL` one: Meta documents that step as app-only. So the job
notifies the owner with the list to graduate in-app, which keeps the views. Optional, all off by default: cross-posting
each winner once to TikTok (draft) and YouTube (private Short) by putting the master file back in the queue with
Instagram pre-marked as done (idempotent, one winner per night, only reels whose CTA is CITAS); seeding the daily video
with the top winner (same hook type, new wording, still judged and fact-checked, published as a trial reel); and an
override that uploads scheduled trial reels with `SS_PERFORMANCE`, where Instagram graduates good performers on its own.
CLI: `pnpm ganadores`.

**"Subí tal reel" (31 dic 2026).** Cuando Johan comparte un reel de prueba con sus seguidores desde la app de Instagram,
lo confirma y ese reel se sube una sola vez a las otras redes de `GANADORES_REDES`, aunque no haya pasado la meta y
aunque `GANADORES_REELS` esté en `avisar`: su palabra es el sí. Se busca por el nombre o por unas palabras del gancho; si
coinciden varios, pregunta cuál. La regla de CITAS sigue (los que dicen GUÍA no se suben) y lo que ya subió no se repite.
```
pnpm ganadores -- --subi "cuántos dejaste" --telegram
```
*English:* the owner confirms which trial reel they just graduated in the Instagram app; the job finds it by file name or
hook words (accent-insensitive) and cross-posts it once to `GANADORES_REDES`, bypassing the view threshold. Same CTA rule
and idempotency as the nightly run.

## Informe Kaizen de los reels y registro de experimentos (30 dic 2026, ADR-071)

**En fácil:** cada reel de prueba se revisa por partes, en el orden en que la gente lo vive: ¿Instagram lo repartió?,
¿se quedaron en los primeros 3 s?, ¿lo vieron hasta el final?, ¿lo mandaron, lo guardaron o comentaron? El informe dice
dónde se cae cada uno, cuál fue el mejor y si de verdad le ganó a los demás (el mismo reel subido dos veces puede sacar el
triple de vistas en una que en otra, así que diferencias más chicas que eso son azar), qué cambiar en el próximo, los virales del día, la mejor hora
para compartir el mejor reel y cuántos seguidores llegaron y se fueron. Las técnicas que probamos quedan en el registro
de experimentos con su veredicto: sirve, no sirve o no se sabe, y por qué. Además el video del día
ya no repite el mismo tutorial (hay 4 y se turnan) y, si el `.env` no trae palabras de búsqueda, busca virales con las
del nicho. Uso: `pnpm kaizen -- --capturas archivo.json` (con números de capturas) o `pnpm kaizen -- --telegram` (con la
base y la API). Sin IA.

**English:** *Kaizen reel report and experiment log.* Each trial reel is diagnosed with a stage-based retention funnel
(distribution, 3-second hook via Meta's `reels_skip_rate`, completion via average watch time over duration, and
send/save/comment signals per view) against public benchmarks. The best reel is only called a winner when it beats the
others by more than the noise factor measured from duplicate uploads; the report also gives the Poisson probability of
seeing at least one comment at that view count. It adds the day's saved virals with how to adapt them, the best two-hour
slot from `online_followers`, and follows vs unfollows from `follows_and_unfollows`. Techniques are tracked as small A/B
tests in a versioned JSON log with median-based verdicts. The daily video now rotates four tutorials and falls back to
niche keywords when none are configured. CLI: `pnpm kaizen`. Zero AI cost.

## Qué formato va ganando, con probabilidad (31 dic 2026, ADR-072)

**En fácil:** cada día salen 3 reels de prueba: 2 del formato que mejor va (el firme) y 1 de un formato nuevo. Cuando un
reel cumple 2 días, se mide. Con eso el informe dice, en porcentaje, qué tan probable es que el nuevo le gane al firme:
con 90 % o más gana y pasa a ser el firme; con 20 % o menos no sirve y se prueba otro; en el medio se sigue probando,
hasta 5 reels. Todos los días a las 8:45 p. m. el servidor mide en vivo tus reels de prueba y tus publicaciones normales,
arma el informe y te lo manda por Jarvis. El informe y el registro con tus cifras se quedan solo en el servidor (texto
liviano, se borra a los 30 días); el repo solo tiene el código y una plantilla sin cifras.

**English:** *Which reel format wins, with a probability.* Each day ships 3 trial reels: 2 of the current best format and
1 challenger. Once a reel is 48 h old it is measured live through the Graph API (views, reach, average watch time and
the new `reels_skip_rate`). Formats are compared on log-views with a pooled standard deviation estimated from the data,
and the report gives P(challenger > incumbent) from a normal approximation. Pre-registered stopping rules: promote at
≥ 90 %, drop at ≤ 20 %, call it a tie after 5 reels. A PM2 cron job runs it nightly at 8:45 p.m., sends it via Telegram
and keeps the text on the server for 30 days. Account figures never reach the public repository (`data/` is ignored).

**El formato nuevo de cada día** sale de una fila de ideas (serie, "por dentro", bucle) y se reconoce por el comienzo del
nombre del archivo: `serie-`, `dentro-`, `bucle-`. *English:* the daily challenger comes from a fixed queue of ideas
(series episode, "what happens inside", agent loop diagram), identified by the file-name prefix.

## Automatizaciones (GitHub Actions)

| Workflow | Cuándo | Qué hace |
|---|---|---|
| `social-collect.yml` | Solo a mano (lo diario corre en Oracle) | Migraciones + recolección de redes (solo tenants con SOCIAL) |
| `marketing-report.yml` | Solo a mano | Informes por Telegram (lo programado corre en el PC) |
| `ci.yml` | Cada PR y push a `develop`/`main` | Pruebas con cobertura mínima del 80 % |

## Documentación

- [`docs/requirements.md`](requirements.md): requisitos funcionales y no funcionales.
- [`docs/architecture-decisions.md`](architecture-decisions.md): decisiones y por qué.
- [`docs/deployment.md`](deployment.md): Neon, GitHub Actions, Koyeb, Oracle y túnel.
- [`TESTING.md`](../TESTING.md): cómo probar.
- [`AGENTS.md`](../AGENTS.md): reglas para agentes de IA que trabajen en este repo.


## Bandeja de publicaciones y prueba de competencia (dic 2026)

**El personaje del león (ADR-012).** Todos los guiones y videos usan la ficha del personaje: nombre, historia, cómo
habla, frases y lo que nunca hace. Para verla:

```bash
pnpm marca
```

El personaje se llama **Lion**, el león viajero de Ruta de Viaje Lion, y cada día le habla a un tipo de cliente
(citas, pedidos o turismo) según la rotación de la ficha. Para cambiar
algo, escribe solo eso en `data/archivo/ficha-personaje.json`, por ejemplo `{ "firma": "Tu negocio no para." }`.
Si un guion de la IA promete resultados, habla de descuentos, mete afán falso o habla técnico, se cambia por la
plantilla y te llega el aviso. Investigación y ficha completa: `docs/marca/personaje-leon.md`.

**Publicar (siempre con tu ✅ en Jarvis):** deja en `data/publicar/pendientes/` una foto o video y, con el mismo nombre,
un `.txt` con el texto del post (y opcional un `.redes` con `instagram,facebook,linkedin`). En Jarvis, `/publicar`
muestra la bandeja con botones ✅ / ❌. Instagram (foto, carrusel o **reel**), Facebook (foto o **video**) y
**LinkedIn** (texto o texto + imagen). Si una red falla, la pieza se queda en la bandeja y te dice qué falló.

```bash
node scripts/publicar.js lista
node scripts/publicar.js publicar 01_caso_bri.jpg instagram,linkedin
node scripts/publicar.js descartar 01_caso_bri.jpg
```

**Competencia (apagada, solo a pedido):** `/competencia` en Jarvis o `node scripts/competencia.js [@canal ...]`.
Trae suscriptores, top videos, cada cuánto publican y **los temas del dueño de pyme que NO tocan** (sin IA: compara sus
títulos contra los temas del documento de estrategia). No guarda nada ni queda programada.

**Modelo de IA fijo:** `services/aiModel.js` (Flash-Lite por defecto, `GEMINI_MODEL` para cambiarlo). Nunca
`gemini-flash-latest`: cambia de modelo y de precio sin aviso.

## Voz de Lion para videos ya armados (ADR-040)

Deja el video `.mp4` con su guion por frases `.voz.json` (`[{"inicio":0,"fin":4.5,"voz":"..."}]`) y sus textos de la
bandeja (`.txt`, `.gancho`, `.redes`, `.prueba`) en `contenido/voz/` (viaja con el paquete al servidor) o en
`data/voz/pendientes/` del servidor. Cada 15 minutos de día, `agentvents-poner-voz` le pone la voz de Lion y lo deja en
`/publicar` de Jarvis. Además Jarvis te manda **dos mensajes**: el video con voz (sin pie) y, después, solo la
descripción con los hashtags, para copiar y pegar al subirlo tú (los avisos van en el resumen, ADR-048)
(ADR-042; si pasa de 50 MB, el límite de Telegram, queda solo en la bandeja). A mano: `pnpm poner-voz --telegram`.
Si el video ya trae música o efectos, quedan bajitos debajo de la voz (ADR-044). Para repetir uno que ya tiene voz:
`pnpm poner-voz --telegram --rehacer nombre` (o `a,b`, o `todos`).
Las frases nunca se montan: se les quita el silencio de Google y, si una no cabe, la siguiente espera (ADR-046).
Nada se publica sin tu ✅. `test/video/ponerVoz.test.js` revisa que cada video de `contenido/voz` esté completo, que
cada frase quepa en su tramo y que no muestre precio ni oferta.

**Kit de videos (ADR-055):** herramientas, ganchos y reglas aprobadas en `docs/marca/kit-de-videos.md`; reels en espera en `contenido/proximos/`.

**Reels en tiza (ADR-043):** `python3 tools/tiza/tiza.py nosotros salida.mp4`. Detalle en `tools/tiza/README.md`.

**Mezcla 3D y 2D (ADR-058):** el gancho y dos escenas en 3D, el resto en 2D con el mismo Lion. Detalle en `tools/lion3d/README.md`.

**Reels 2D con capas (ADR-047):** `python3 tools/oveja/render.py salida.mp4`. Detalle en `tools/oveja/README.md`.

**¿A qué hora te queda bien? (ADR-052):** `python3 tools/oveja/render.py salida.mp4 --historia tools/dos-horas`. Detalle en
`tools/dos-horas/README.md`.

**Sip, ahí estaré (ADR-054, serie IA para tu negocio de citas):** `python3 tools/oveja/render.py salida.mp4 --historia tools/sip-ahi-estare`.
Detalle en `tools/sip-ahi-estare/README.md`.

**El día 1 con tu ayudante (ADR-050):** `node tools/dia1/render.js salida.mp4`. Detalle en `tools/dia1/README.md`.

**A mano vs con ayudante (ADR-051):** `node tools/amano/render.js salida.mp4`. Detalle en `tools/amano/README.md`.
