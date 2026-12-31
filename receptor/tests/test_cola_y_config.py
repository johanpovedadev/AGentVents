"""La fila (Redis Streams) y la configuración."""

import pytest

from receptor.cola import ColaRedis
from receptor.config import desde_entorno, leer_rutas

from .conftest import necesita_redis_real


@necesita_redis_real
async def test_fila_publica_lee_confirma_y_recupera_pendientes(redis_real):
    redis = redis_real
    cola = ColaRedis(redis)
    await cola.preparar()
    await cola.preparar()  # el grupo ya existe: no es error
    assert await cola.publicar(41) and await cola.publicar(42)
    leidos = await cola.leer(bloqueo_ms=10)
    assert [e for _, e in leidos] == [41, 42]
    await cola.confirmar(leidos[0][0])
    # El mensajero "se cayó" sin confirmar el 42: al volver, con el mismo nombre, lo lee primero.
    otra_vez = await ColaRedis(redis).leer(pendientes=True)
    assert [e for _, e in otra_vez] == [42]
    assert await cola.largo() == 2 and await cola.sana()


async def test_fila_caida_no_rompe_nada():
    class Caido:
        async def xgroup_create(self, *a, **k):
            raise RuntimeError("otro error")

        async def xadd(self, *a, **k):
            raise ConnectionError("x")

        async def xlen(self, *a):
            raise ConnectionError("x")

        async def ping(self):
            raise ConnectionError("x")

    cola = ColaRedis(Caido())
    assert await cola.publicar(1) is False
    assert await cola.largo() is None and await cola.sana() is False
    with pytest.raises(RuntimeError):
        await cola.preparar()


def test_rutas_validas_e_invalidas():
    ok = leer_rutas('{"johan313": {"tenant_id": 1, "token": "' + "t" * 24 + '", "destino": "http://127.0.0.1:8099/evolution/x"}}')
    assert ok["johan313"].tenant_id == 1
    assert leer_rutas("  ") == {}
    for malo in ('{"a": {"tenant_id": 1, "token": "corto", "destino": "http://x"}}',
                 '{"a": {"tenant_id": "1", "token": "' + "t" * 24 + '", "destino": "http://x"}}',
                 '{"a": {"tenant_id": 1, "token": "' + "t" * 24 + '", "destino": "ftp://x"}}'):
        with pytest.raises(ValueError):
            leer_rutas(malo)


def test_config_desde_entorno_y_admin():
    c = desde_entorno({"DATABASE_URL": "postgresql://x", "DATABASE_SSL": "false", "RECEPTOR_ADMIN_TOKEN": "a" * 32,
                       "RECEPTOR_ENTREGADOR": "0", "RECEPTOR_CONCURRENCIA": "0"})
    assert (c.puerto, c.database_ssl, c.admin_prendido, c.entregador, c.concurrencia) == (8110, False, True, False, 1)
    assert desde_entorno({}).admin_prendido is False


async def test_fila_con_redis_falso_publica_y_lee(redis_falso):
    cola = ColaRedis(redis_falso)
    assert await cola.publicar(5)
    assert [e for _, e in await cola.leer(bloqueo_ms=1)] == [5]
