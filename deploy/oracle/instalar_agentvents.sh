#!/usr/bin/env bash
# Instala/actualiza AGentVents en el servidor de Oracle. Lo llama scripts/windows/mudar_agentvents_oracle.bat
# con ~/agentvents_oracle.tgz (codigo + .env del PC). Idempotente: se puede correr las veces que haga falta.
# - La base es la del CRM en el mismo servidor (Postgres en Docker, 127.0.0.1:5432), esquema "social".
# - Lion Platform se llama por dentro (http://127.0.0.1:8081/api/v1), sin salir a internet.
set -euo pipefail
NUEVO=~/agentvents.nuevo
DEST=~/agentvents
STACK_ENV=~/lion-stack/.env

echo "== 1. Descomprimiendo"
rm -rf "$NUEVO" && mkdir -p "$NUEVO"
tar -xzf ~/agentvents_oracle.tgz -C "$NUEVO"
[ -f "$NUEVO/.env" ] || { echo "FALTA .env en el paquete"; exit 1; }

echo "== 2. Ajustando .env para el servidor"
[ -f "$STACK_ENV" ] || { echo "FALTA $STACK_ENV (primero la mudanza del CRM)"; exit 1; }
PGPASS=$(grep -E '^POSTGRES_PASSWORD=' "$STACK_ENV" | cut -d= -f2-)
[ -n "$PGPASS" ] || { echo "No encontre POSTGRES_PASSWORD"; exit 1; }
poner() { # poner CLAVE VALOR: reemplaza o agrega la linea en el .env
  local k=$1 v=$2 f="$NUEVO/.env"
  grep -v -E "^$k=" "$f" > "$f.tmp" || true
  printf '%s=%s\n' "$k" "$v" >> "$f.tmp" && mv "$f.tmp" "$f"
}
poner DATABASE_URL "postgresql://postgres:${PGPASS}@127.0.0.1:5432/lionplatform"
poner DATABASE_SSL false
poner LION_PLATFORM_BASE_URL "http://127.0.0.1:8081/api/v1"
# WhatsApp del 313 por Evolution (mismo servidor): la clave la deja escucha_313.sh de saas-bot en ~/lion-stack/.env.
EVOKEY=$(grep -E '^EVOLUTION_APIKEY=' "$STACK_ENV" | tail -1 | cut -d= -f2-)
if [ -n "$EVOKEY" ]; then
  poner EVOLUTION_URL "http://127.0.0.1:8090"
  poner EVOLUTION_APIKEY "$EVOKEY"
  poner EVOLUTION_INSTANCE "johan313"
else
  echo "   (sin EVOLUTION_APIKEY en $STACK_ENV: el envío de ventas queda sin WhatsApp hasta correr escucha_313.sh)"
fi
# Estados del 313 (ADR-039): el gancho con el link del video va a la carpeta de estados pendientes de saas-bot.
# Se pone sola si saas-bot está en el servidor; así no hay que tocar el .env a mano.
ESTADOS313="$HOME/lion-stack/saas-bot/bot-wasap/data/estados/service_store_vip/pendientes"
if [ -d "$HOME/lion-stack/saas-bot/bot-wasap" ]; then
  mkdir -p "$ESTADOS313" 2>/dev/null || true
  if [ -w "$ESTADOS313" ]; then
    poner WA_ESTADOS_DIR "$ESTADOS313"
    echo "   Estados del 313: el gancho de cada video va a $ESTADOS313"
  else
    echo "   AVISO: no puedo escribir en $ESTADOS313; los estados del 313 quedan sin gancho del video"
  fi
else
  echo "   (sin saas-bot en ~/lion-stack: los estados del 313 quedan sin gancho del video)"
fi
# La voz de Lion en el video de la oficina (ADR-027). Solo dice si la llave está, nunca la muestra.
if grep -qE '^GOOGLE_TTS_API_KEY=.+' "$NUEVO/.env"; then
  echo "   Voz de Lion (Google): llave puesta"
else
  echo "   AVISO: falta GOOGLE_TTS_API_KEY en el .env del PC; el video de la oficina no podrá salir con voz"
fi
# Llaves que solo están en el servidor (las agregaste allá y no en el .env del PC): antes se perdían en cada
# actualización porque el .env nuevo reemplazaba al anterior. Ahora se conservan; si la llave está en los dos, gana
# la del PC. Solo se cuentan, nunca se muestran.
if [ -f "$DEST/.env" ]; then
  conservadas=0
  while IFS= read -r linea; do
    k=${linea%%=*}
    case "$k" in ''|\#*) continue ;; esac
    [[ "$k" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    if ! grep -qE "^$k=" "$NUEVO/.env"; then
      printf '%s\n' "$linea" >> "$NUEVO/.env"
      conservadas=$((conservadas + 1))
    fi
  done < "$DEST/.env"
  echo "   Llaves que solo estaban en el servidor y se conservan: $conservadas"
fi
chmod 600 "$NUEVO/.env"

echo "== 3. Dependencias"
# La oficina de contenido (agentvents-oficina) arma el video con FFmpeg. No se instala solo: si falta, se avisa.
command -v ffmpeg >/dev/null 2>&1 || echo "   AVISO: falta FFmpeg en el servidor; la oficina no podrá armar el video. Para instalarlo: sudo apt-get install -y ffmpeg"
(cd "$NUEVO" && npm ci --omit=dev --no-audit --no-fund >/dev/null)
# Receptor de avisos en Python (ADR-062): si ya se instaló una vez (instalar_receptor.sh), se ponen al día sus librerías.
if [ -x "$HOME/.venvs/receptor/bin/pip" ]; then
  "$HOME/.venvs/receptor/bin/pip" install -q -r "$NUEVO/receptor/requirements.txt" || echo "   AVISO: no pude poner al día las librerías del receptor"
fi

echo "== 4. Migraciones del esquema social"
(cd "$NUEVO" && node scripts/migrate.js)
# Catálogo de la oficina para la pantalla "Oficina" de Lion Platform (ADR-025): nombre, puesto y hora de cada agente.
(cd "$NUEVO" && node scripts/registrarAgentes.js)

echo "== 5. Cambio de version (la anterior queda en ~/agentvents.anterior)"
# Los nombres de las tareas salen del mismo ecosystem.oracle.config.js: así ninguna queda fuera de la lista. Antes la
# lista iba escrita a mano y le faltaban agentvents-referentes y agentvents-youtube-comentarios, que corrían en cada
# actualización (el 24 dic 2026 el reporte semanal salió un jueves y dos veces).
TAREAS=$(cd "$NUEVO" && node -e "console.log(require('./deploy/oracle/ecosystem.oracle.config.js').tareas.map((t) => t.name).join(' '))")
VIEJAS=""
[ -f "$DEST/deploy/oracle/ecosystem.oracle.config.js" ] && VIEJAS=$(cd "$DEST" && node -e "console.log(require('./deploy/oracle/ecosystem.oracle.config.js').tareas.map((t) => t.name).join(' '))" 2>/dev/null || true)
# shellcheck disable=SC2086
pm2 delete $TAREAS $VIEJAS >/dev/null 2>&1 || true
rm -rf ~/agentvents.anterior
[ -d "$DEST" ] && mv "$DEST" ~/agentvents.anterior
mv "$NUEVO" "$DEST"
# Lo que el servidor guarda en data/ (envíos de ventas, reportes y borradores del blog) no viene en el paquete: se pasa
# de la versión anterior para no perderlo en cada actualización.
if [ -d ~/agentvents.anterior/data ]; then cp -a ~/agentvents.anterior/data "$DEST/"; fi
rm -f ~/agentvents_oracle.tgz
# Caddy (contenedor de lion-stack) sirve los videos de la bandeja desde la carpeta de AGentVents. Al cambiar la carpeta
# arriba, Caddy se queda apuntando a la vieja (ya borrada) y los videos dan 404, así que Instagram no los puede
# descargar para publicarlos (28 dic 2026). Se reinicia aquí: la web, el CRM y el timbre de Meta se cortan unos segundos.
# En fácil: es como cerrar y volver a abrir el Explorador de Windows después de mover una carpeta.
sudo -n docker restart lion-stack-caddy-1 >/dev/null 2>&1 || echo "AVISO: no pude reiniciar Caddy; los videos de la bandeja pueden dar 404"

echo "== 6. Tareas en PM2"
cd "$DEST"
# Solo se registran: cada una corre a su hora (cron_restart). Se paran ya para que no corran ahora mismo. Mientras tanto,
# la marca .registrando le dice a scripts/conRegistro.js que no trabaje: PM2 las prende un ratico y un publicador alcanzaba
# a gastar un intento (30 dic 2026).
touch "$DEST/.registrando"
pm2 start deploy/oracle/ecosystem.oracle.config.js >/dev/null
# shellcheck disable=SC2086
pm2 stop $TAREAS >/dev/null
rm -f "$DEST/.registrando"
pm2 save >/dev/null
pm2 ls | grep -E "agentvents|name"

echo "== 7. Prueba: login en el CRM y lectura de la base"
node -e "
require('dotenv').config();
const db = require('./services/social/db');
(async () => {
  const r = await fetch(process.env.LION_PLATFORM_BASE_URL + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.LION_EMAIL, password: process.env.LION_PASSWORD }) });
  console.log('CRM login:', r.status);
  const m = await db.query('SELECT count(*)::int AS n FROM social.schema_migrations');
  console.log('Migraciones social:', m[0].n);
  process.exit(r.status === 200 ? 0 : 1);
})().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
"
echo "== 8. Llaves de las redes (no muestra ninguna llave)"
node scripts/revisarLlaves.js || echo "Alguna llave falla: mira la linea con la X."

echo "== 9. WhatsApp del 313 en Evolution (para el envío de ventas; no manda nada)"
node -e "
require('dotenv').config();
const { createEvolutionWhatsapp } = require('./services/evolutionWhatsapp');
(async () => {
  const wa = createEvolutionWhatsapp();
  console.log(await wa.isConnected() ? '313 conectado en Evolution: OK' : '313 NO conectado: en Jarvis /vincular johan313');
  console.log('Envío de ventas desde el servidor:', process.env.VENTAS_ENVIO === '1' ? 'PRENDIDO' : 'apagado (VENTAS_ENVIO=1 para prenderlo)');
})().catch((e) => console.log('No pude revisar Evolution:', e.message));
"

echo "== 10. Google del blog (Search Console, AdSense, Blogger; no muestra ninguna llave)"
node -e "
require('dotenv').config();
const g = require('./services/blog/googleAuth');
(async () => {
  if (g.mode() !== 'api') { console.log('Blog:', g.motivoApagado()); return; }
  await g.crearSesionGoogle().accessToken();
  console.log('Google del blog conectado: OK (reporte jueves 5:50, borrador viernes 6:10)');
})().catch((e) => console.log('Google del blog falla:', e.message));
"

echo LISTO_AGENTVENTS
