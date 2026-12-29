"""La fila: Redis Streams (ADR-062).

En fácil: el portero anota en la libreta (Postgres) y además le pasa un papelito con el número del aviso al mensajero
por una fila rápida (Redis). Si la fila se cae, no se pierde nada: el mensajero igual revisa la libreta cada rato
(barrido). Redis es la velocidad; Postgres es la verdad. Truco: "Redis corre, Postgres recuerda".

Técnico:
    - XADD publica el id del evento (nunca el texto del cliente) en el stream `lion:receptor:eventos`.
    - Grupo de consumidores `entregadores` con XREADGROUP: cada papelito lo toma un solo mensajero.
    - XACK al terminar. Si el mensajero se cae antes, el papelito queda "pendiente" en Redis y al volver lo lee primero
      (id "0" = mis pendientes), porque el nombre del consumidor es fijo.
    - Degradar con gracia: si Redis no responde, publicar() devuelve False y el aviso sale por el barrido de Postgres.
"""

from __future__ import annotations

import logging
from typing import Any

STREAM = "lion:receptor:eventos"
GRUPO = "entregadores"
MAX_LARGO = 100_000

log = logging.getLogger("receptor.cola")


class ColaRedis:
    def __init__(self, redis: Any, consumidor: str = "entregador-1") -> None:
        self.redis = redis
        self.consumidor = consumidor
        self._grupo_listo = False

    async def preparar(self) -> None:
        """Crea el grupo si no existe (BUSYGROUP = ya existía, no es error)."""
        try:
            await self.redis.xgroup_create(STREAM, GRUPO, id="0", mkstream=True)
        except Exception as e:  # noqa: BLE001
            if "BUSYGROUP" not in str(e):
                raise
        self._grupo_listo = True

    async def publicar(self, evento_id: int) -> bool:
        try:
            await self.redis.xadd(STREAM, {"id": str(evento_id)}, maxlen=MAX_LARGO, approximate=True)
            return True
        except Exception as e:  # noqa: BLE001 - sin fila igual se entrega por el barrido
            log.warning("no pude publicar %s en Redis: %s", evento_id, e)
            return False

    async def leer(self, cantidad: int = 20, bloqueo_ms: int = 5000, pendientes: bool = False) -> list[tuple[str, int]]:
        """Devuelve [(id_en_redis, id_evento)]. Con pendientes=True trae los que este consumidor no alcanzó a confirmar."""
        if not self._grupo_listo:
            await self.preparar()
        respuesta = await self.redis.xreadgroup(
            GRUPO, self.consumidor, {STREAM: "0" if pendientes else ">"}, count=cantidad, block=None if pendientes else bloqueo_ms
        )
        salida: list[tuple[str, int]] = []
        for _stream, mensajes in respuesta or []:
            for msg_id, campos in mensajes:
                crudo = campos.get(b"id") if b"id" in campos else campos.get("id")
                salida.append((_texto(msg_id), int(_texto(crudo))))
        return salida

    async def confirmar(self, msg_id: str) -> None:
        await self.redis.xack(STREAM, GRUPO, msg_id)

    async def largo(self) -> int | None:
        try:
            return int(await self.redis.xlen(STREAM))
        except Exception:  # noqa: BLE001
            return None

    async def sana(self) -> bool:
        try:
            return bool(await self.redis.ping())
        except Exception:  # noqa: BLE001
            return False


def _texto(valor: Any) -> str:
    return valor.decode() if isinstance(valor, bytes) else str(valor)
