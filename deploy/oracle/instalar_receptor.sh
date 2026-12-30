#!/usr/bin/env bash
# =====================================================================================================================
# Instala el receptor de avisos en Oracle (ADR-062). Se corre UNA vez; después se actualiza solo con AGentVents.
#
# EN FÁCIL: monta al portero (receptor en Python) y su fila (Redis) en el servidor, sin tocar lo que ya funciona.
# WhatsApp sigue llegando directo a la escucha del 313 hasta que se corra, aparte, cambiar_webhook_313.sh receptor.
# Es como en Windows cuando instalas un programa nuevo al lado del viejo y cambias el acceso directo solo al final.
#
# Qué hace:
#   1. Entorno de Python propio en ~/.venvs/receptor (como una carpeta "Program Files" solo para el receptor).
#   2. Redis en Docker (contenedor lion-redis, 127.0.0.1:6380, 128 MB, con clave, guarda en disco).
#   3. Llaves nuevas en ~/agentvents/.env solo si faltan (nunca cambia ni muestra las que ya hay).
#   4. Registra y prende agentvents-receptor en PM2 (127.0.0.1:8110) y prueba /salud.
#
# Uso (en el servidor):  bash ~/agentvents/deploy/oracle/instalar_receptor.sh
# =====================================================================================================================
set -euo pipefail

AGV=${AGENTVENTS_DIR:-$HOME/agentvents}
ENV_AGV="$AGV/.env"
ENV_STACK=${LION_STACK_ENV:-$HOME/lion-stack/.env}
VENV=$HOME/.venvs/receptor
REDIS_DIR=$HOME/lion-redis
REDIS_PUERTO=6380
PUERTO=8110

leer() { { grep -hE "^$1=" "$2" 2>/dev/null || true; } | tail -n1 | cut -d= -f2- | tr -d '\r"'"'"; }
poner() { grep -qE "^$1=" "$ENV_AGV" || printf '%s=%s\n' "$1" "$2" >> "$ENV_AGV"; }
libre() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

[ -f "$ENV_AGV" ] || { echo "No encuentro $ENV_AGV: primero instala AGentVents."; exit 1; }

echo "== 1. Entorno de Python"
if [ ! -x "$VENV/bin/python" ]; then
  python3 -m venv "$VENV" 2>/dev/null || {
    echo "   Falta el paquete de entornos de Python. Instálalo con: sudo apt-get install -y python3-venv"; exit 1; }
fi
"$VENV/bin/pip" install -q --upgrade pip
"$VENV/bin/pip" install -q -r "$AGV/receptor/requirements.txt"

echo "== 2. Redis (la fila)"
mkdir -p "$REDIS_DIR"; chmod 700 "$REDIS_DIR"
if [ ! -f "$REDIS_DIR/redis.conf" ]; then
  # La clave va en un archivo, no en la línea de comandos (ahí la vería cualquiera con ps).
  printf 'requirepass %s\nappendonly yes\nmaxmemory 96mb\nmaxmemory-policy noeviction\n' "$(openssl rand -hex 24)" > "$REDIS_DIR/redis.conf"
fi
# Redis corre dentro del contenedor con su propio usuario (uid 999), no con el de este servidor: el archivo tiene que
# poder leerlo cualquiera (644). Lo protege la carpeta, que solo abre este usuario (700). Con 600, Redis no arrancaba
# y el contenedor quedaba reiniciándose (30 dic 2026).
chmod 644 "$REDIS_DIR/redis.conf"
ESTADO_REDIS=$(sudo -n docker inspect -f '{{.State.Status}}' lion-redis 2>/dev/null || true)
if [ "$ESTADO_REDIS" != running ]; then
  # No existe, o existe pero está parado o reiniciándose: se crea de nuevo (los datos quedan en el volumen).
  [ -n "$ESTADO_REDIS" ] && { echo "   lion-redis estaba '$ESTADO_REDIS': lo creo de nuevo"; sudo -n docker rm -f lion-redis >/dev/null 2>&1 || true; }
  if ! libre "$REDIS_PUERTO"; then echo "   El puerto $REDIS_PUERTO está ocupado: no arranco Redis (regla 6)."; exit 78; fi
  sudo -n docker run -d --name lion-redis --restart unless-stopped -p "127.0.0.1:$REDIS_PUERTO:6379" --memory 128m \
    -v "$REDIS_DIR/redis.conf:/usr/local/etc/redis/redis.conf:ro" -v lion-redis-data:/data \
    redis:7-alpine redis-server /usr/local/etc/redis/redis.conf >/dev/null
  sleep 3
  ESTADO_REDIS=$(sudo -n docker inspect -f '{{.State.Status}}' lion-redis 2>/dev/null || true)
  if [ "$ESTADO_REDIS" != running ]; then
    echo "   Redis no arrancó (estado '$ESTADO_REDIS'). Últimas líneas:"; sudo -n docker logs --tail 5 lion-redis 2>&1 | sed 's/^/     /'
    sudo -n docker stop lion-redis >/dev/null 2>&1 || true   # que no quede reiniciándose
    exit 1
  fi
fi
CLAVE_REDIS=$(sed -n 's/^requirepass //p' "$REDIS_DIR/redis.conf")
poner REDIS_URL "redis://:$CLAVE_REDIS@127.0.0.1:$REDIS_PUERTO/0"

echo "== 3. Llaves del receptor (solo las que faltan)"
poner RECEPTOR_ADMIN_TOKEN "$(openssl rand -hex 24)"
poner RECEPTOR_TOKEN_313 "$(openssl rand -hex 16)"
TENANT=$(leer SOCIAL_TENANT_ID "$ENV_AGV")
HOOK_313=$(leer ESCUCHA_313_WEBHOOK "$ENV_STACK")
TOKEN_313=$(leer RECEPTOR_TOKEN_313 "$ENV_AGV")
if [ -z "$TENANT" ] || [ -z "$HOOK_313" ]; then
  echo "   Falta SOCIAL_TENANT_ID en $ENV_AGV o ESCUCHA_313_WEBHOOK en $ENV_STACK: no puedo armar la ruta del 313."; exit 1
fi
poner RECEPTOR_RUTAS "{\"johan313\":{\"tenant_id\":$TENANT,\"token\":\"$TOKEN_313\",\"destino\":\"http://127.0.0.1:8099/evolution/$HOOK_313\"}}"
chmod 600 "$ENV_AGV"

echo "== 4. PM2"
if ! pm2 describe agentvents-receptor >/dev/null 2>&1 && ! libre "$PUERTO"; then
  echo "   El puerto $PUERTO está ocupado: no arranco el receptor (regla 6)."; exit 78
fi
cd "$AGV"
pm2 start deploy/oracle/ecosystem.oracle.config.js --only agentvents-receptor >/dev/null
pm2 save >/dev/null
# Espera hasta 30 s: la primera conexión a Neon y a Redis puede tardar más que un reinicio normal.
for _ in $(seq 1 15); do curl -fsS -m 5 "http://127.0.0.1:$PUERTO/salud" >/dev/null 2>&1 && break; sleep 2; done
if curl -fsS -m 5 "http://127.0.0.1:$PUERTO/salud"; then
  echo; echo "Listo: receptor en 127.0.0.1:$PUERTO. WhatsApp todavía llega directo a la escucha."
  echo "Para que pase por el receptor: bash $AGV/deploy/oracle/cambiar_webhook_313.sh receptor"
else
  echo "El receptor no contestó /salud. Mira: pm2 logs agentvents-receptor --lines 30"; exit 1
fi
