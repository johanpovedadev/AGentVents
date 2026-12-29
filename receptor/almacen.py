"""La libreta del portero: social.evento_entrante en Postgres (migración 011, ADR-062).

En fácil: todo lo que llega se anota aquí antes de entregarlo. Si el programa se reinicia, la libreta sigue ahí y el
mensajero retoma donde iba. Truco: "lo que no está anotado, no pasó".

Técnico:
    - Bandeja de entrada durable (inbox pattern): guardar() antes de responder 200.
    - Idempotencia: UNIQUE (fuente, instancia, clave) + ON CONFLICT DO NOTHING. El mismo aviso dos veces cuenta una.
    - Reclamo atómico: tomar() es un solo UPDATE ... WHERE ... RETURNING. Dos mensajeros nunca entregan el mismo aviso.
    - Reintentos con espera que crece (backoff) y bandeja de fallidos (dead-letter) al quinto fallo.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

MAX_INTENTOS = 5
# Espera antes de cada reintento, en segundos: 2 s, 10 s, 1 min, 5 min. Truco: "dos, diez, uno, cinco, a la bandeja".
ESPERAS_S = (2, 10, 60, 300)
# Un ENTREGANDO que nadie tocó en este tiempo es de un mensajero que se cayó.
COLGADO_S = 120


def espera_reintento(intento: int) -> int:
    """Segundos de espera después del intento número `intento` (1, 2, ...)."""
    return ESPERAS_S[min(max(intento - 1, 0), len(ESPERAS_S) - 1)]


@dataclass(frozen=True)
class Evento:
    id: int
    tenant_id: int
    instancia: str
    payload: Any
    intentos: int


class Almacen(Protocol):
    """Lo que el portero y el mensajero necesitan de la libreta. Postgres en producción; uno en memoria en pruebas."""

    async def guardar(self, *, tenant_id: int, fuente: str, instancia: str, clave: str, payload: Any) -> tuple[int, bool]: ...
    async def tomar(self, evento_id: int) -> Evento | None: ...
    async def marcar_entregado(self, evento_id: int) -> None: ...
    async def marcar_fallido(self, evento: Evento, error: str) -> str: ...
    async def vencidos(self, limite: int = 200) -> list[int]: ...
    async def conteos(self) -> list[dict[str, Any]]: ...
    async def fallidos(self, limite: int = 50) -> list[dict[str, Any]]: ...
    async def reintentar(self, evento_id: int) -> bool: ...
    async def purgar(self) -> int: ...
    async def sano(self) -> bool: ...


class PostgresAlmacen:
    """Almacen sobre psycopg 3 (async) con un pool pequeño: Neon gratis aguanta pocas conexiones."""

    def __init__(self, pool: Any) -> None:
        self.pool = pool

    async def _uno(self, sql: str, params: tuple = ()) -> Any:
        async with self.pool.connection() as con:
            cur = await con.execute(sql, params)
            return await cur.fetchone() if cur.description else None

    async def _todos(self, sql: str, params: tuple = ()) -> list[Any]:
        async with self.pool.connection() as con:
            cur = await con.execute(sql, params)
            return await cur.fetchall()

    async def guardar(self, *, tenant_id, fuente, instancia, clave, payload):
        fila = await self._uno(
            """INSERT INTO social.evento_entrante (tenant_id, fuente, instancia, clave, payload)
               VALUES (%s, %s, %s, %s, %s::jsonb)
               ON CONFLICT (fuente, instancia, clave) DO NOTHING RETURNING id""",
            (tenant_id, fuente, instancia, clave, json.dumps(payload)),
        )
        if fila:
            return int(fila[0]), True
        existente = await self._uno(
            "SELECT id FROM social.evento_entrante WHERE fuente = %s AND instancia = %s AND clave = %s",
            (fuente, instancia, clave),
        )
        return int(existente[0]), False

    async def tomar(self, evento_id):
        fila = await self._uno(
            """UPDATE social.evento_entrante
                  SET estado = 'ENTREGANDO', intentos = intentos + 1, actualizado_at = now()
                WHERE id = %s
                  AND (estado = 'PENDIENTE'
                       OR (estado = 'FALLIDO' AND proximo_intento <= now())
                       OR (estado = 'ENTREGANDO' AND actualizado_at < now() - make_interval(secs => %s)))
            RETURNING id, tenant_id, instancia, payload, intentos""",
            (evento_id, COLGADO_S),
        )
        if not fila:
            return None
        return Evento(id=int(fila[0]), tenant_id=int(fila[1]), instancia=fila[2], payload=fila[3], intentos=int(fila[4]))

    async def marcar_entregado(self, evento_id):
        # Llegó: se borra el texto (regla 18). Queda solo que llegó y cuándo.
        await self._uno(
            """UPDATE social.evento_entrante
                  SET estado = 'ENTREGADO', payload = NULL, ultimo_error = NULL, entregado_at = now(), actualizado_at = now()
                WHERE id = %s""",
            (evento_id,),
        )

    async def marcar_fallido(self, evento, error):
        estado = "MUERTO" if evento.intentos >= MAX_INTENTOS else "FALLIDO"
        await self._uno(
            """UPDATE social.evento_entrante
                  SET estado = %s, ultimo_error = %s, actualizado_at = now(),
                      proximo_intento = now() + make_interval(secs => %s)
                WHERE id = %s""",
            (estado, error[:300], espera_reintento(evento.intentos), evento.id),
        )
        return estado

    async def vencidos(self, limite=200):
        filas = await self._todos(
            """SELECT id FROM social.evento_entrante
                WHERE (estado = 'PENDIENTE' AND recibido_at < now() - interval '30 seconds')
                   OR (estado = 'FALLIDO' AND proximo_intento <= now())
                   OR (estado = 'ENTREGANDO' AND actualizado_at < now() - make_interval(secs => %s))
                ORDER BY id LIMIT %s""",
            (COLGADO_S, limite),
        )
        return [int(f[0]) for f in filas]

    async def conteos(self):
        filas = await self._todos(
            "SELECT instancia, estado, count(*) FROM social.evento_entrante GROUP BY instancia, estado ORDER BY 1, 2"
        )
        return [{"instancia": f[0], "estado": f[1], "cantidad": int(f[2])} for f in filas]

    async def fallidos(self, limite=50):
        # Sin el texto del mensaje: para revisar basta saber de dónde vino, cuántas veces falló y por qué.
        filas = await self._todos(
            """SELECT id, instancia, intentos, ultimo_error, recibido_at FROM social.evento_entrante
                WHERE estado = 'MUERTO' ORDER BY id DESC LIMIT %s""",
            (limite,),
        )
        return [
            {"id": int(f[0]), "instancia": f[1], "intentos": int(f[2]), "ultimo_error": f[3], "recibido_at": _iso(f[4])}
            for f in filas
        ]

    async def reintentar(self, evento_id):
        fila = await self._uno(
            """UPDATE social.evento_entrante
                  SET estado = 'PENDIENTE', intentos = 0, proximo_intento = now(), actualizado_at = now()
                WHERE id = %s AND estado = 'MUERTO' AND payload IS NOT NULL RETURNING id""",
            (evento_id,),
        )
        return fila is not None

    async def purgar(self):
        # Entregados de más de 3 días se borran; a los muertos de más de 7 días se les borra el texto.
        borrados = await self._todos(
            """DELETE FROM social.evento_entrante
                WHERE estado = 'ENTREGADO' AND entregado_at < now() - interval '3 days' RETURNING id"""
        )
        await self._uno(
            """UPDATE social.evento_entrante SET payload = NULL
                WHERE estado = 'MUERTO' AND payload IS NOT NULL AND recibido_at < now() - interval '7 days'"""
        )
        return len(borrados)

    async def sano(self):
        try:
            return (await self._uno("SELECT 1")) is not None
        except Exception:  # noqa: BLE001 - para /salud cualquier falla cuenta como "no sano"
            return False


def _iso(valor: Any) -> str | None:
    return valor.isoformat() if isinstance(valor, datetime) else valor
