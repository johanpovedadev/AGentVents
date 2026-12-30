#!/usr/bin/env bash
# =====================================================================================================================
# Vigilante del receptor de avisos (ADR-063). Lo corre auto_actualizar.sh de saas-bot cada 10 minutos en Oracle.
#
# En fácil: lee el interruptor del repositorio (receptor.conf) y deja el servidor como dice. Si el receptor está
# prendido pero no contesta, devuelve el WhatsApp del 313 a la ruta directa para que ningún mensaje se quede afuera,
# y lo vuelve a pasar por el receptor cuando se recupera.
#
# Técnico: reconciliación de estado declarativo (GitOps): estado deseado en el repo, estado real en el servidor, y en
# cada vuelta se corrige la diferencia. Healthcheck con umbral de 2 fallas y rollback automático de la ruta.
#
# Salida: líneas "AVISO: ..." (urgente) y "RESUMEN: ..." (al resumen del día) que auto_actualizar.sh manda a Johan.
# Nunca imprime llaves.
# =====================================================================================================================
set -uo pipefail

AGV=${AGENTVENTS_DIR:-$HOME/agentvents}
CONF=${RECEPTOR_CONF:-$AGV/deploy/oracle/receptor.conf}
ESTADO=${RECEPTOR_ESTADO_DIR:-$HOME/lion-stack/auto/estado}
INSTALAR=${RECEPTOR_INSTALAR:-$AGV/deploy/oracle/instalar_receptor.sh}
CAMBIAR=${RECEPTOR_CAMBIAR:-$AGV/deploy/oracle/cambiar_webhook_313.sh}
VENV_PY=${RECEPTOR_PYTHON:-$HOME/.venvs/receptor/bin/python}
SALUD=${RECEPTOR_SALUD_URL:-http://127.0.0.1:8110/salud}
UMBRAL=${RECEPTOR_UMBRAL_FALLAS:-2}

mkdir -p "$ESTADO"
RUTA_F="$ESTADO/receptor_ruta"      # receptor | directo (lo que este vigilante dejó puesto en Evolution)
FALLAS_F="$ESTADO/receptor_fallas"  # revisiones seguidas sin /salud
FALLO_INST_F="$ESTADO/receptor_instalar_fallo"  # existe mientras la instalación siga fallando (avisa una sola vez)

modo=$(grep -E '^RECEPTOR_MODO=' "$CONF" 2>/dev/null | tail -n1 | cut -d= -f2 | tr -d '\r" ')
case "$modo" in apagado|instalado|prendido) ;; *) echo "AVISO: receptor.conf tiene un modo desconocido ('$modo'); no hago nada."; exit 0 ;; esac
ruta=$(cat "$RUTA_F" 2>/dev/null || echo directo)
fallas=$(cat "$FALLAS_F" 2>/dev/null || echo 0)

poner_ruta() {  # $1 = receptor | directo
  if bash "$CAMBIAR" "$1" >/dev/null 2>&1; then echo "$1" > "$RUTA_F"; return 0; fi
  return 1
}
sano() { curl -fsS -m 5 "$SALUD" >/dev/null 2>&1; }
corriendo() {
  [ "$(pm2 jlist 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{const a=JSON.parse(d).find(x=>x.name==="agentvents-receptor");process.stdout.write(a?a.pm2_env.status:"")}catch(_){}})')" = online ]
}

# --- apagado: WhatsApp directo y receptor detenido ---------------------------------------------------------------------
if [ "$modo" = apagado ]; then
  if [ "$ruta" = receptor ]; then
    if poner_ruta directo; then echo "AVISO: interruptor en apagado: el WhatsApp del 313 volvió a la ruta directa."
    else echo "AVISO: interruptor en apagado, pero no pude devolver el WhatsApp del 313 a la ruta directa."; fi
  fi
  if corriendo; then pm2 stop agentvents-receptor >/dev/null 2>&1 && pm2 save >/dev/null 2>&1; echo "RESUMEN: receptor detenido (interruptor en apagado)."; fi
  echo 0 > "$FALLAS_F"
  exit 0
fi

# --- instalado o prendido: que exista y esté corriendo -----------------------------------------------------------------
# Una instalación que había fallado y ya contesta (por ejemplo, se arregló en otra vuelta): se avisa y se limpia.
if [ -f "$FALLO_INST_F" ] && [ -x "$VENV_PY" ] && corriendo && sano; then
  rm -f "$FALLO_INST_F"
  echo "RESUMEN: el receptor ya quedó instalado y contesta (modo $modo)."
fi

# También si la instalación anterior falló y sigue sin contestar: PM2 lo puede mostrar "online" reiniciándose solo,
# pero lo que faltaba (por ejemplo Redis) solo lo arregla el instalador.
if [ ! -x "$VENV_PY" ] || ! corriendo || { [ -f "$FALLO_INST_F" ] && ! sano; }; then
  if bash "$INSTALAR" > "$ESTADO/receptor_instalar.log" 2>&1; then
    rm -f "$FALLO_INST_F"
    echo "RESUMEN: receptor instalado y prendido en el servidor (modo $modo)."
  else
    [ "$ruta" = receptor ] && poner_ruta directo
    if [ ! -f "$FALLO_INST_F" ]; then
      touch "$FALLO_INST_F"
      motivo=$(grep -v '^\s*$' "$ESTADO/receptor_instalar.log" 2>/dev/null | tail -n1 | sed 's/^[[:space:]]*//' | cut -c1-200)
      echo "AVISO: no pude instalar el receptor (lo vuelvo a intentar cada 10 minutos). WhatsApp sigue por la ruta directa.${motivo:+ Última línea: $motivo} Detalle en ~/lion-stack/auto/estado/receptor_instalar.log"
    fi
    exit 0
  fi
fi

if [ "$modo" = instalado ]; then
  if [ "$ruta" = receptor ]; then
    poner_ruta directo && echo "AVISO: interruptor en instalado: el WhatsApp del 313 volvió a la ruta directa (el receptor sigue prendido para pruebas)."
  fi
  exit 0
fi

# --- prendido: revisión de salud y ruta --------------------------------------------------------------------------------
if sano; then
  echo 0 > "$FALLAS_F"
  # Se pone en cada vuelta: así se corrige solo si escucha_313.sh la devolvió a directo.
  if poner_ruta receptor; then
    [ "$ruta" != receptor ] && echo "AVISO: el WhatsApp del 313 ahora pasa por el receptor (guarda, encola y reintenta)."
  else
    echo "AVISO: el receptor está sano pero no pude pasarle el WhatsApp del 313; sigue por la ruta directa."
  fi
  exit 0
fi

fallas=$((fallas + 1))
echo "$fallas" > "$FALLAS_F"
if [ "$fallas" -ge "$UMBRAL" ]; then
  if [ "$ruta" = receptor ]; then
    if poner_ruta directo; then
      echo "AVISO: el receptor no contestó $fallas revisiones seguidas: devolví el WhatsApp del 313 a la ruta directa para no perder mensajes. Detalle: pm2 logs agentvents-receptor"
    else
      echo "AVISO: el receptor no contesta y no pude devolver el WhatsApp a la ruta directa. Revisar ya."
    fi
  fi
  pm2 restart agentvents-receptor >/dev/null 2>&1 || true
fi
exit 0
