"""Dobles para las pruebas del receptor. Nunca hay red real ni IA: el destino es un transporte falso de httpx."""

from __future__ import annotations

from typing import Any

import os

import fakeredis
import pytest
from redis.asyncio import Redis

from receptor.almacen import COLGADO_S, MAX_INTENTOS, Evento, espera_reintento
from receptor.config import Config, Ruta

TOKEN = "t" * 30
ADMIN = "a" * 40


class Reloj:
    def __init__(self) -> None:
        self.t = 1_000.0

    def __call__(self) -> float:
        return self.t


class MemoriaAlmacen:
    """Imita social.evento_entrante con las mismas reglas que el SQL (las prueba contra Postgres real test_almacen_postgres)."""

    def __init__(self, reloj: Reloj | None = None) -> None:
        self.reloj = reloj or Reloj()
        self.filas: dict[int, dict[str, Any]] = {}
        self.claves: dict[tuple, int] = {}
        self.caida = False

    def _check(self) -> None:
        if self.caida:
            raise ConnectionError("Postgres caído")

    async def guardar(self, *, tenant_id, fuente, instancia, clave, payload):
        self._check()
        k = (fuente, instancia, clave)
        if k in self.claves:
            return self.claves[k], False
        i = len(self.filas) + 1
        ahora = self.reloj()
        self.filas[i] = dict(id=i, tenant_id=tenant_id, instancia=instancia, payload=payload, estado="PENDIENTE",
                             intentos=0, proximo=ahora, recibido=ahora, actualizado=ahora, error=None)
        self.claves[k] = i
        return i, True

    def _libre(self, f) -> bool:
        ahora = self.reloj()
        return (f["estado"] == "PENDIENTE" or (f["estado"] == "FALLIDO" and f["proximo"] <= ahora)
                or (f["estado"] == "ENTREGANDO" and f["actualizado"] < ahora - COLGADO_S))

    async def tomar(self, evento_id):
        self._check()
        f = self.filas.get(evento_id)
        if not f or not self._libre(f):
            return None
        f.update(estado="ENTREGANDO", intentos=f["intentos"] + 1, actualizado=self.reloj())
        return Evento(id=f["id"], tenant_id=f["tenant_id"], instancia=f["instancia"], payload=f["payload"], intentos=f["intentos"])

    async def marcar_entregado(self, evento_id):
        self.filas[evento_id].update(estado="ENTREGADO", payload=None, error=None)

    async def marcar_fallido(self, evento, error):
        estado = "MUERTO" if evento.intentos >= MAX_INTENTOS else "FALLIDO"
        self.filas[evento.id].update(estado=estado, error=error, proximo=self.reloj() + espera_reintento(evento.intentos))
        return estado

    async def vencidos(self, limite=200):
        self._check()
        ahora = self.reloj()
        ids = [f["id"] for f in self.filas.values()
               if (f["estado"] == "PENDIENTE" and f["recibido"] < ahora - 30) or (f["estado"] != "PENDIENTE" and self._libre(f))]
        return sorted(ids)[:limite]

    async def conteos(self):
        c: dict[tuple, int] = {}
        for f in self.filas.values():
            c[(f["instancia"], f["estado"])] = c.get((f["instancia"], f["estado"]), 0) + 1
        return [{"instancia": i, "estado": e, "cantidad": n} for (i, e), n in sorted(c.items())]

    async def fallidos(self, limite=50):
        return [{"id": f["id"], "instancia": f["instancia"], "intentos": f["intentos"], "ultimo_error": f["error"], "recibido_at": None}
                for f in self.filas.values() if f["estado"] == "MUERTO"][:limite]

    async def reintentar(self, evento_id):
        f = self.filas.get(evento_id)
        if not f or f["estado"] != "MUERTO" or f["payload"] is None:
            return False
        f.update(estado="PENDIENTE", intentos=0, proximo=self.reloj())
        return True

    async def purgar(self):
        return 0

    async def sano(self):
        return not self.caida

    def estados(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for f in self.filas.values():
            out[f["estado"]] = out.get(f["estado"], 0) + 1
        return out


def ruta(destino: str = "http://escucha.test/evolution/x") -> Ruta:
    return Ruta(instancia="johan313", tenant_id=1, token=TOKEN, destino=destino)


def config(**kw) -> Config:
    base = dict(database_url="postgresql://prueba", rutas={"johan313": ruta()}, admin_token=ADMIN)
    base.update(kw)
    return Config(**base)


def aviso(n: int = 1, texto: str = "Hola, vi el video") -> dict:
    return {"event": "messages.upsert", "instance": "johan313",
            "data": {"key": {"id": f"MSG{n}", "remoteJid": f"57300000{n:04d}@s.whatsapp.net", "fromMe": False},
                     "message": {"conversation": texto}}}


@pytest.fixture
def reloj() -> Reloj:
    return Reloj()


@pytest.fixture
def almacen(reloj) -> MemoriaAlmacen:
    return MemoriaAlmacen(reloj)


REDIS_REAL = os.environ.get("RECEPTOR_TEST_REDIS_URL", "")
necesita_redis_real = pytest.mark.skipif(not REDIS_REAL, reason="falta RECEPTOR_TEST_REDIS_URL (en CI hay un Redis de verdad)")


@pytest.fixture
async def redis_real():
    """Redis de verdad (CI y local). fakeredis no implementa bien leer los pendientes ("0") ni el bloqueo."""
    r = Redis.from_url(REDIS_REAL)
    await r.flushdb()
    yield r
    await r.flushdb()
    await r.aclose()


@pytest.fixture
def redis_falso():
    return fakeredis.FakeAsyncRedis()
