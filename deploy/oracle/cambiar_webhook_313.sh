#!/usr/bin/env bash
# =====================================================================================================================
# Cambia por dónde le llegan a la escucha del 313 los avisos de WhatsApp (ADR-062).
#
#   receptor  → Evolution le avisa al receptor (8110), que anota, pone en fila y le entrega a la escucha (8099).
#   directo   → como antes: Evolution le avisa directo a la escucha. Es la vuelta atrás si algo sale mal.
#
# En fácil: es cambiar el acceso directo. Truco: "receptor para la avalancha, directo para volver atrás".
# Ojo: deploy/oracle/escucha_313.sh de saas-bot vuelve a poner "directo" cada vez que se corre. Después de correrlo,
# corre otra vez este script con "receptor".
#
# Uso (en el servidor):  bash ~/agentvents/deploy/oracle/cambiar_webhook_313.sh receptor|directo
# =====================================================================================================================
set -euo pipefail

MODO=${1:-}
ENV_AGV=${AGENTVENTS_DIR:-$HOME/agentvents}/.env
ENV_STACK=${LION_STACK_ENV:-$HOME/lion-stack/.env}
EVO=${EVOLUTION_URL:-http://127.0.0.1:8090}
INST=${EVOLUTION_INSTANCE:-johan313}

leer() { grep -hE "^$1=" "$2" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '\r"'"'"; }
K=$(leer EVOLUTION_APIKEY "$ENV_STACK")
[ -n "$K" ] || { echo "Falta EVOLUTION_APIKEY en $ENV_STACK"; exit 1; }

case "$MODO" in
  receptor)
    curl -fsS -m 5 http://127.0.0.1:8110/salud >/dev/null || { echo "El receptor no contesta en 8110: instálalo primero (instalar_receptor.sh)."; exit 1; }
    TOKEN=$(leer RECEPTOR_TOKEN_313 "$ENV_AGV")
    [ -n "$TOKEN" ] || { echo "Falta RECEPTOR_TOKEN_313 en $ENV_AGV"; exit 1; }
    URL="http://127.0.0.1:8110/hooks/evolution/$INST/$TOKEN" ;;
  directo)
    HOOK=$(leer ESCUCHA_313_WEBHOOK "$ENV_STACK")
    [ -n "$HOOK" ] || { echo "Falta ESCUCHA_313_WEBHOOK en $ENV_STACK"; exit 1; }
    URL="http://127.0.0.1:8099/evolution/$HOOK" ;;
  *) echo "Uso: $0 receptor|directo"; exit 2 ;;
esac

# Mismos eventos que pone escucha_313.sh: mensajes nuevos y sus confirmaciones de lectura.
curl -fsS -m 15 -X POST -H "apikey: $K" -H 'Content-Type: application/json' "$EVO/webhook/set/$INST" \
  -d "{\"webhook\":{\"enabled\":true,\"url\":\"$URL\",\"byEvents\":false,\"base64\":false,\"events\":[\"MESSAGES_UPSERT\",\"MESSAGES_UPDATE\"]}}" >/dev/null
echo "Listo: los avisos de WhatsApp de $INST ahora van por el modo '$MODO'."
