# Despliegue

Todo el agente funciona hoy sin servidor propio: GitHub Actions lo corre por horario y los datos quedan en Neon.

## 1. Neon (base de datos)

**Qué es:** PostgreSQL "serverless". La base existe siempre, pero el motor que la procesa se apaga solo tras unos 5 minutos sin consultas y se enciende con la siguiente. Por eso el plan gratis alcanza: solo consume cuando algo la usa.

**Plan gratis (2026):** 0,5 GB de almacenamiento y 100 horas de cómputo al mes por proyecto. El primer plan de pago no tiene cuota fija: se paga por uso.

**Por qué Neon:**
- Es el mismo Postgres del CRM.
- No pide tarjeta.
- Permite copiar la base ("branch") para pruebas.

**Pasos:**
1. Usar el mismo proyecto Neon de `lion-platform-api`.
2. Copiar el connection string (`postgresql://…?sslmode=require`) como secreto `DATABASE_URL`.
3. El esquema `social` lo crea el propio workflow con `scripts/migrate.js`.

## 2. GitHub Actions con cron (el "despertador")

**Qué es:** GitHub enciende una máquina temporal a la hora indicada, instala el proyecto, corre el script y la apaga. Cada corrida queda registrada con sus logs en la pestaña Actions.

**Cómo leer el cron:** `minuto hora día mes día-de-semana`, en **UTC**. Bogotá es UTC−5, así que se suman 5 horas: `17 6 * * *` son las 01:17 en Bogotá.

**Límites a tener en cuenta:**
- El horario no es exacto: con carga se retrasa minutos, sobre todo en punto, y en casos raros se salta una ejecución.
- En repos **públicos**, GitHub desactiva los horarios tras 60 días sin commits.
- En repos **privados** el plan gratis trae 2.000 minutos al mes. Este agente usa del orden de 150 a 200.
- Solo corre desde la rama por defecto (`main`).

**Secretos a configurar** (Settings → Secrets and variables → Actions):

| Secreto | Para |
|---|---|
| `DATABASE_URL` | Neon |
| `LION_PLATFORM_BASE_URL`, `LION_EMAIL`, `LION_PASSWORD` | Licencias y prospectos (cuenta SUPER_ADMIN) |
| `GEMINI_API_KEY` | Intenciones y diagnóstico de ventas |
| `HERMES_BOT_TOKEN`, `HERMES_CHAT_ID` | Avisos por Telegram |
| `FB_PAGE_ACCESS_TOKEN`, `IG_BUSINESS_ACCOUNT_ID`, `META_GRAPH_BASE_URL`, `IG_ACCESS_TOKEN` (opcional) | Instagram |
| `FB_PAGE_ID` | Escucha de mensajes: id de la página de Facebook (el token de página debe tener `pages_messaging`, `pages_read_engagement` e `instagram_manage_messages`) |
| `SOCIAL_INBOX_TENANT_ID` (opcional) | Tenant dueño de la cuenta conectada. Si no está, la escucha usa `SOCIAL_TENANT_ID`, después la única cuenta propia de Instagram registrada y al final tu negocio Lion (`SOCIAL_TENANT_SLUG`), igual que los demás agentes (ADR-029) |
| `YOUTUBE_API_KEY` | YouTube |
| `SOCIAL_TENANT_ID` | Tenant del informe semanal de redes |

Si faltan `DATABASE_URL` o los de Lion Platform, el recolector y la escucha **no fallan**: quedan en pausa con un aviso amarillo en el resumen de la corrida (antes fallaban todos los días).

Secretos que ya no se usan y se pueden borrar: `HUBSPOT_ACCESS_TOKEN`, `SLACK_WEBHOOK_URL`.

## 3. Lion Platform API (Koyeb hoy, Oracle como opción)

El agente necesita que `lion-platform-api` responda para verificar licencias.

- **Koyeb free (actual):** 512 MB de RAM, 0,1 vCPU, una sola instancia por cuenta, y se duerme tras 1 hora sin tráfico. Al despertar, Spring Boot tarda en arrancar; `fetch` espera, así que el recolector no falla, solo demora.
- **Oracle Cloud Always Free (en evaluación):** servidor Arm de 2 CPU y 12 GB de RAM (en 2026 Oracle redujo el plan a la mitad), sin dormir.
  - Ahí podrían correr la API, los bots de WhatsApp y la parte en vivo de este agente (fase 4).
  - Pide tarjeta para verificar identidad.
  - Puede costar conseguir capacidad Arm.
  - Hay que administrar el servidor.
  - Si se adopta, se documenta como ADR nuevo en `lion-platform-api`.

## 4. Túnel para lo que corre en vivo (fase 4)

El chat por Telegram y el webhook de comentarios de Instagram necesitan un proceso encendido con URL pública. El plan es exponerlo con Cloudflare Tunnel, igual que los bots, desde el servidor 24/7 (tu PC u Oracle). El webhook de Meta exige una URL fija, así que hace falta un túnel con nombre y dominio propio en Cloudflare; el túnel rápido (`trycloudflare.com`) cambia de URL en cada reinicio.

## 5. Servidor de Oracle (actual, desde nov 2026)

Los informes y las tareas de redes corren en el servidor de Oracle junto al CRM, igual que Leo y la heladería. Las claves salen del `.env` del PC: **no hace falta cargarlas en GitHub**.

1. Doble clic en `scripts\windows\mudar_agentvents_oracle.bat` (PC). Empaca el código y el `.env`, lo sube y corre `deploy/oracle/instalar_agentvents.sh`.
2. En el servidor el `.env` se ajusta solo:
   - `DATABASE_URL` → Postgres del CRM en el mismo servidor (`127.0.0.1:5432/lionplatform`, esquema `social`).
   - `LION_PLATFORM_BASE_URL` → `http://127.0.0.1:8081/api/v1` (por dentro, sin salir a internet).
3. PM2 corre cada tarea a su hora (`deploy/oracle/ecosystem.oracle.config.js`, hora de Bogotá):

| Tarea | Hora | Antes |
|---|---|---|
| `agentvents-seguimientos` | lun–sáb 6:00 (plan de ventas a Jarvis) | PM2 del PC |
| `agentvents-ventas` | lunes 8:10 | PM2 del PC |
| `agentvents-marketing` | lunes 8:20 | PM2 del PC |
| `agentvents-redes-metricas` | diario 6:47 (solo avisa fallas reales) | GitHub Actions (`social-collect.yml`) |
| `agentvents-analista` | lunes 7:30 (resumen de la semana a Jarvis) | nuevo (19 dic 2026) |
| `agentvents-referentes` | domingo 8:00 (reporte de Dan Martell y Alex Hormozi a Jarvis) | nuevo (20 dic 2026) |
| `agentvents-ventas-envio` | lun–vie 9:35 (manda por el 313 en Evolution lo aprobado a mano y el plan; **apagado hasta `--prender`**) | tarea de Cowork del PC |
| `agentvents-blog-reporte` | jueves 5:50 (Search Console + AdSense; recomienda 2 entradas) | tarea de Cowork del PC |
| `agentvents-blog-agente` | viernes 6:10 (deja UN borrador en Blogger; publicar espera el sí) | tarea de Cowork del PC |
| `agentvents-oficina` | diario 9:00 (lunes también el estudio de virales; arma el video con Lion y su voz de Google; si Lion lo aprueba queda como borrador en TikTok y Short privado en YouTube, y te llega a Telegram con el texto para pegar; nunca en público) | 20 dic 2026, ADR-024 y ADR-027 |
| `agentvents-salon` | cada 15 min de 7 a 22 (sube lotes con tu ✅, mide a las 72 h, arma el siguiente cada 3 días; nunca publica sin ✅) | nuevo (20 dic 2026, ADR-028) |
| `agentvents-carruseles` | 12:30 p. m., uno por día en Instagram y Facebook (1:30, 2:30 y 3:30 solo reintentan). Solo sube los que tienen `aprobado.txt`; pausa con `CARRUSELES_AUTO=0` | nuevo (29 dic 2026, ADR-064) |
| `agentvents-redes-mensajes` | cada 2 h (avisa solo mensajes nuevos; fallas, solo a las 7 a. m.; sin redes conectadas, nada) | GitHub Actions (`social-inbox.yml`) |

**Ventas por WhatsApp desde el servidor (20 dic 2026).** El plan de las 6:00 deja los mensajes del día en
`data/plan_ventas/<fecha>.json` y `agentvents-ventas-envio` los manda por el 313 (Evolution, instancia `johan313`) con las
mismas reglas de la tarea de Cowork: máximo 5 nuevos al día, seguimientos solo a quien respondió alguna vez, pausas de 4
a 9 minutos, de 9:30 a 11:30 (o 2:30 a 5:30), y para todo si WhatsApp avisa un límite o bloqueo. A quien ya lleva 2
seguimientos no se le repite: el plan le propone a Johan un mensaje nuevo con una oferta de valor (sección "Para
revisar"). Está **apagado** por defecto.

*Mensajes aprobados a mano (30 dic 2026, ADR-067).* Si apruebas un mensaje especial para un negocio, sale de primero, aunque
no esté en el plan de las 6:00. En Lion Platform van las dos cosas: el próximo paso empieza por `Aprobado` y una nota dice
`APROBADO: <mensaje>`. Si un día no alcanza a salir, sigue aprobado para el siguiente día hábil.

*Prender, apagar y revisar* (en el servidor, dentro de `~/agentvents`):

```bash
node scripts/enviarPlanVentas.js --revisar   # interruptor, conexión del 313, plan de hoy y aprobados; no manda nada
node scripts/enviarPlanVentas.js --prender   # antes, apagar la tarea de Cowork "Ventas: enviar el plan de Jarvis"
node scripts/enviarPlanVentas.js --apagar
```

El interruptor queda en `data/ventas_envio.json`, que las actualizaciones conservan: ya no hace falta tocar el `.env` del PC ni
correr el `.bat`. Es como un acceso directo de Windows que no cambia aunque reinstales el programa. El paso 9 del
instalador muestra la misma revisión. En los festivos de fecha fija (1 de enero, 25 de diciembre…) no sale nada.

**Blog desde el servidor (20 dic 2026, ADR-019).** Para prenderlo, una sola vez en el PC:

1. En Google Cloud (proyecto de la cuenta Master Tecno Reparaciones, el mismo de YouTube) > APIs y servicios > Biblioteca,
   habilita **Google Search Console API**, **AdSense Management API** y **Blogger API v3** (y, cuando llegue el permiso,
   **Google Ads API**).
2. Doble clic en `scripts\windows\autorizar_google_blog.bat`: se abre Google, entras con la cuenta del blog y aceptas.
   La llave queda en el `.env` del PC y el mismo `.bat` corre `mudar_agentvents_oracle.bat`, que la sube al servidor
   (`~/agentvents/.env`). El paso 10 del instalador dice si quedó conectado.
3. Apaga en Cowork "Reporte semanal del blog (jueves)" y "Agente del blog (viernes, publica en Chrome)" para que no corran doble.

Si Google responde `redirect_uri_mismatch`, en Credenciales agrega `http://127.0.0.1:8765/` al cliente OAuth. Si la
pantalla de consentimiento está en "Prueba", Google vence el permiso a los 7 días: pásala a "En producción".
Publicar un borrador: `node scripts/blogPublicar.js --borrador <id>` (el id sale en el mensaje del viernes).

4. El importador de chats de WhatsApp (`agentvents-importar-chats`) **se queda en el PC**: lee los archivos de `data\chats_entrantes` de ese PC y habla con el CRM por su URL pública.
5. Para cambiar una clave: se edita el `.env` del PC y se vuelve a correr el `.bat` (es idempotente; la versión anterior queda en `~/agentvents.anterior`).

Los flujos `social-collect.yml` y `social-inbox.yml` de GitHub Actions quedan deshabilitados para no correr dos veces.

**Revisión del 19 dic 2026 (por qué "el recolector no corre desde noviembre"):** en GitHub, `social-collect.yml` falló del 11 al 19 de noviembre siempre en el mismo paso, "Aplicar migraciones pendientes", con `Falta la variable de entorno DATABASE_URL`: el secreto nunca se cargó, así que nunca llegó a llamar a Instagram ni a YouTube. El 20 de noviembre se deshabilitó a propósito porque la tarea pasó a Oracle (`agentvents-redes-metricas`). Para saber si la de Oracle trae datos: `pm2 logs agentvents-redes-metricas --lines 50` en el servidor, `pnpm revisar-llaves`, o el aviso del analista del lunes.
