# AGENTS.md — agente de redes y ventas

> 📜 **Primero lee [`REGLAS_ECOSISTEMA.md`](REGLAS_ECOSISTEMA.md)**: reglas obligatorias de TODOS los proyectos de Johan (gitflow, pruebas antes de subir, puertos libres antes de arrancar, multitenant, bots que no pierden chats, secretos). Lo de abajo es propio de este proyecto.

Instrucciones para agentes de IA (Claude Code, Copilot, Cursor, etc.) que trabajen en este repositorio.

## Qué es

Agente Node.js (CommonJS, Node 22) de Lion Platform para redes sociales y ventas. No es el CRM ni el bot de WhatsApp: habla con `lion-platform-api` por HTTP y con la base Neon solo en el esquema `social`.

## Reglas que no se rompen

1. **Multi-tenant.** Toda tabla de `social` con datos de cliente lleva `tenant_id`, y toda consulta de lectura filtra por él. Nunca mezclar datos de dos tenants en una respuesta.
2. **Licencias.** Antes de entregar un servicio a un tenant, verificar su producto con `services/licenseService.js` (`SOCIAL` para redes, `CRM` para ventas). Lion Platform es la única fuente de verdad: no copiar licencias a otra tabla ni cachearlas entre ejecuciones. Si no se pueden verificar, **fallar cerrado**.
3. **Solo APIs oficiales** (Graph API de Meta, YouTube Data API). Nada de scraping sin una decisión explícita documentada en `docs/architecture-decisions.md`.
4. **Dato ausente = `null`, nunca 0.** El alcance de un competidor no es 0; es desconocido.
5. **El agente no inventa cifras.** Todo número de un informe sale de la base o de una API, no del modelo.
6. **Acciones que cambian algo afuera** (crear, publicar) piden aprobación salvo `AUTO_APPROVE_ACTIONS=true`.
7. **Migraciones**: archivo nuevo en `migrations/NNN_nombre.sql`; nunca editar uno ya aplicado.
8. **Secretos**: solo en `.env` local o GitHub Secrets. Nunca en el código ni en los commits.
9. **Puertos libres antes de arrancar (regla del 17 oct 2026, todos los proyectos).** Todo servicio que escuche en un puerto, como el webhook o panel de redes en el 3100, primero se registra en el registro único `config/ports.json` del repo saas-bot y se valida con `node scripts/check-ports.js --new <puerto>`. Nunca se deja corriendo en PM2 a mano desde una rama de trabajo: va en el `ecosystem.config.js` de saas-bot (límite de reinicios) y se arranca con `npm run start:safe -- <app>`. Origen: `agentes-redes` apuntaba a `scripts/runRedes.js` de la rama `feature/agente-redes-sociales`. Al cambiar de rama el archivo desapareció, PM2 lo reinició unos 3,5 millones de veces y terminó tumbando a todos los bots.

## Receptor de avisos (Python, ADR-062)

`receptor/` es el único código Python de servidor de este repo: FastAPI + PostgreSQL (`social.evento_entrante`) +
Redis Streams. Pruebas con `pytest --cov=receptor` (80 % mínimo, `.coveragerc`), contra Postgres y Redis reales con
`RECEPTOR_TEST_DATABASE_URL` y `RECEPTOR_TEST_REDIS_URL` (en CI, job `receptor`). Detalle en `receptor/README.md`.
En Oracle se prende y se apaga solo con `deploy/oracle/receptor.conf` (ADR-069); el vigilante es
`deploy/oracle/vigilar_receptor.sh` y sus pruebas están en `test/deploy/vigilarReceptor.test.js`.

## Gitflow

- `main`: lo que está en producción. Solo recibe PR desde `develop` (o `hotfix/*`).
- `develop`: integración. Recibe PR desde `feature/*`.
- `feature/<tema>`: una rama por cambio, creada desde `develop`.
- `hotfix/<tema>`: desde `main`, se une a `main` y a `develop`.
- Antes de abrir un PR: `pnpm test` debe pasar (cobertura mínima 80 % en líneas, funciones y ramas). CI lo vuelve a correr.

## Estructura

```
services/
  agent.js               orquesta intenciones, aprobación y avisos
  intentParser.js        lenguaje natural → intención (Gemini)
  licenseService.js      licencias por tenant (Lion Platform)
  lionPlatformClient.js  API de Lion Platform
  salesReportService.js  diagnóstico de ventas
  marketingReportService.js
  metaPublisher.js       publicar en Facebook/Instagram (reels de prueba con trial_params y música con la Audio API)
  publisher/
    queue.js             bandeja de Jarvis (pendientes, .redes, .job, .prueba, .hecho)
    publishQueued.js     reparto del video maestro con tu ✅: TikTok borrador, Instagram, YouTube privado, Facebook (ADR-017)
    carruseles.js        un carrusel aprobado por día a Instagram y Facebook, desde contenido/carruseles (ADR-064)
    tiktokPublisher.js   TikTok Content Posting API "Upload" (borrador en tu bandeja)
    youtubePublisher.js  YouTube videos.insert (Short privado)
    reelsDePrueba.js     versiones con otro gancho del video ganador, como reels de prueba
    reelsProgramados.js  agenda de reels de prueba, 3 por día (ADR-065); usa la selección del día si existe
    selectorReels.js     escogedor de los 3 reels del día según el kit, los virales guardados y tus vistas (ADR-067)
    ganadores.js         reels de prueba ganadores: mide, guarda los de 100+ vistas, avisa para compartirlos y, si se prende, los sube a otras redes y los usa de semilla (ADR-070)
  notifier.js            Telegram
  social/
    connectors/          instagram.js, youtube.js, tiktok.js (misma interfaz: fetchAccount)
    connectors/tiktokSimulado.js  datos falsos de TikTok para probar sin gastar
    connectors/tiktokPropio.js    TU cuenta de TikTok gratis por la Display API oficial (ADR-021)
    viralFinder.js       buscador de videos virales (YouTube Shorts o Instagram gratis, TikTok de pago) + por qué pegaron (ADR-009, ADR-013, ADR-014)
    connectors/youtubeVirales.js  Shorts más vistos del nicho por la YouTube Data API (gratis)
    connectors/instagramVirales.js  reels de cuentas de referencia por Business Discovery (gratis, ADR-014)
    estudioVirales.js    estudio semanal: duración, hora, gancho, tema y red que más rinden (solo lee la base, sin IA)
    ganchos.js           banco de ganchos: tipo de gancho, competencia o cuenta grande, validado si rindió 2× su creador (ADR-016)
    analytics.js         funciones puras: mediana, score atípico, cuadrantes
    diagnosticoReels.js  dónde se cae cada reel (reparto, gancho, historia, señal), ruido y mejor hora (ADR-071)
    registroExperimentos.js  libreta de técnicas probadas con su veredicto (data/kaizen en el servidor; plantilla sin cifras en contenido/experimentos)
    informeKaizen.js     informe del día de los reels: el mejor y por qué, formatos, normales, virales, hora y seguidores (pnpm kaizen)
    formatos.js          qué formato va ganando, con probabilidad; 2 del firme y 1 nuevo por día (ADR-072)
    horarios.js          mejores horarios para publicar según TUS videos frente a lo normal de tu cuenta (ADR-036)
    collector.js         recolector diario
    commentAgent.js      agente de comentarios (respuesta, reintentos y bandeja de fallidos en social.comment_reply)
    filaComentarios.js   fila del timbre de Meta: apunta primero, 2 a la vez, barrido de reintentos (ADR-061)
    inboxCollector.js    escucha de mensajes (Instagram Direct y Messenger) → social.message y Lion Platform
    connectors/metaInbox.js  conversaciones de la página vía Graph API
    accountService.js    registrar cuentas
    socialReportService.js
    db.js                Postgres (Neon)
  video/                 armado del video diario (ADR-010)
    archive.js           lista y elige clips del archivo de viajes
    plan.js              tomas, tiempos y subtítulos
    formato.js           avatar un día por semana, el león los demás
    guion.js             guion propio a partir de un viral (sin cifras inventadas); escribe 3 o 4 versiones (escribirConJuez)
    juezCiego.js         juez ciego: califica las versiones sin saber cuál es cuál y solo la mejor pasa a animar (ADR-066)
    verificadorDatos.js  verificador de datos: cada cifra o dato del guion con su fuente en contenido/datos-comprobados.json, antes del juez (ADR-068)
    personalidad.js      el león habla como Johan (base o data/archivo/personalidad.md)
    videoDelDia.js       virales → guion → video → bandeja de Jarvis, para tu ✅
    pruebaSocial.js      números reales del agente en el estudio de pilates (los únicos que puede decir un guion)
    bandeja.js           publicador: deja el video en /publicar con su texto
    jobs.js              estados del video en social.video_job (publicado, medido)
    analista.js          analista semanal: qué ganó, qué perdió y los 7 videos siguientes
    ffmpeg.js            arma el comando de FFmpeg (vertical 1080x1920)
    voice.js             voz: simulada, grabada o clonada (ElevenLabs, apagada)
    whisper.js           subtítulos desde la voz grabada (opcional)
    producer.js          une todo; nunca publica
    lion3d.js            guion → plan de Lion hablando en su estudio 3D (ADR-041)
    historia3d.js        guion por tomas → plan de una historia 3D; ninguna toma pasa de 3,2 s (ADR-045); mezcla tomas 3D y 2D (ADR-058)
    diseccion.js         disecciona un video paso a paso: FFmpeg mide (duración, cortes, cuándo suena) y Gemini mira cómo se hizo (ADR-036)
  oficina/oficina.js     la oficina de agentes: tablero (--estado) y jornada sin IA: lunes estudio, diario video; en Oracle a las 9:00 con el video a Telegram (ADR-022, ADR-024)
  oficina/lion.js        Lion, el jefe: revisa cada trabajo con reglas fijas y lo aprueba o devuelve (ADR-025)
  oficina/registro.js    anota cada corrida en social.job_run para la pantalla Oficina de Lion Platform
  oficina/catalogo.js    nombre, puesto y horario de cada agente (social.agente)
  salon/estilos.js       los 6 estilos de Lion por FFmpeg (vector, cómic, pizarra, pixel, chat, texto) y el mosaico (ADR-028)
  salon/salon.js         salón de pruebas: lote de reels de prueba con un ✅, medición a las 72 h y ganador (ADR-028)
  salon/metricas.js      métricas de un reel por su id de Instagram
  cliArgs.js             lector de argumentos de los scripts
  branding/
    ficha.js             ficha del personaje del león (ADR-011)
    agenteBranding.js    aplica la ficha a cada guion y video
migrations/              SQL del esquema social
assets/personajes/       poses de los personajes (leon/cerrada.png, leon/abierta.png)
tools/dibujarLeon.py     dibuja el león (Pillow); solo para cambiarlo
assets/fondos/           fondos de la marca para los videos de Lion cuando no están tus fotos (tools/dibujarFondos.py)
docs/marca/kit-de-videos.md  kit aprobado por Johan (herramientas, ganchos, reglas): leerlo antes de armar un reel nuevo (ADR-055)
contenido/carruseles/    un carrusel por carpeta; con aprobado.txt sale solo, uno por día (LEEME.md)
contenido/datos-comprobados.json  banco de datos comprobados (fuente, enlace y fecha); lo que no está aquí no lo dice un guion (ADR-068)
contenido/proximos/      reels terminados que esperan turno; pasar a contenido/voz los manda a la fila de voz
scripts/                 CLI: juezCiego (pnpm juez), verificarDatos (pnpm verificar), selectorReels (pnpm selector-reels), ganadores (pnpm ganadores), runAgent, migrate, collectSocial, collectMessages, addAccount, buscarVirales, armarVideo, videoDelDia, analistaSemanal, estudioVirales, oficina, salonPruebas, diseccionarVideo
```

## Agregar una red nueva

Crear `services/social/connectors/<red>.js` que exporte `fetchAccount(account)` y devuelva `{ account: { externalId, followers, mediaCount }, media: [...] }` con el mismo formato de métricas de los otros conectores. Registrarlo en `collector.js` y `accountService.js`, y agregar la red al `CHECK` de `social.account` con una migración nueva.

## Documentación

- `README.md` (inglés) y `README.es.md` (español) presentan el proyecto y cambian juntos. No se les agrega cada
  función nueva.
- Cada función nueva se documenta en `docs/GUIA_OPERACION.md` (guía de operación, en español) y su decisión en
  `docs/architecture-decisions.md`.
