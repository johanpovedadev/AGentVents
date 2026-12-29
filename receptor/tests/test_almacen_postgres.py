"""La libreta contra PostgreSQL de verdad (CI levanta un Postgres 16; en local: RECEPTOR_TEST_DATABASE_URL).

Prueba el SQL que el doble en memoria imita: idempotencia, reclamo atómico, backoff, bandeja de fallidos y la regla 18
(el texto del cliente se borra al entregar).
"""

import asyncio
import os
from pathlib import Path

import pytest
from psycopg_pool import AsyncConnectionPool

from receptor.almacen import MAX_INTENTOS, PostgresAlmacen

URL = os.environ.get("RECEPTOR_TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not URL, reason="falta RECEPTOR_TEST_DATABASE_URL (en CI hay un Postgres de verdad)")
MIGRACION = Path(__file__).resolve().parents[2] / "migrations" / "011_receptor_eventos.sql"


@pytest.fixture
async def pg():
    pool = AsyncConnectionPool(URL, min_size=1, max_size=4, open=False)
    await pool.open(wait=True, timeout=10)
    async with pool.connection() as con:
        await con.execute("CREATE SCHEMA IF NOT EXISTS social")
        await con.execute("DROP TABLE IF EXISTS social.evento_entrante")
        await con.execute(MIGRACION.read_text(encoding="utf-8"))
    yield PostgresAlmacen(pool), pool
    await pool.close()


async def sql(pool, q, *p):
    async with pool.connection() as con:
        cur = await con.execute(q, p)
        return await cur.fetchall() if cur.description else None


async def guardar(a, clave="m1", payload=None):
    return await a.guardar(tenant_id=1, fuente="evolution", instancia="johan313", clave=clave, payload=payload or {"t": "hola"})


async def test_guardar_es_idempotente_y_tomar_es_atomico(pg):
    a, pool = pg
    i, nuevo = await guardar(a)
    j, otra = await guardar(a)
    assert (i, nuevo, otra) == (j, True, False)
    # Dos mensajeros a la vez: solo uno lo toma.
    tomados = await asyncio.gather(a.tomar(i), a.tomar(i))
    assert sum(t is not None for t in tomados) == 1
    ev = next(t for t in tomados if t)
    assert (ev.tenant_id, ev.instancia, ev.payload, ev.intentos) == (1, "johan313", {"t": "hola"}, 1)


async def test_entregado_borra_el_texto(pg):
    a, pool = pg
    i, _ = await guardar(a)
    await a.tomar(i)
    await a.marcar_entregado(i)
    fila = (await sql(pool, "SELECT estado, payload, entregado_at IS NOT NULL FROM social.evento_entrante WHERE id = %s", i))[0]
    assert fila == ("ENTREGADO", None, True)
    assert await a.tomar(i) is None


async def test_fallido_espera_su_hora_y_al_quinto_queda_muerto_y_se_puede_reintentar(pg):
    a, pool = pg
    i, _ = await guardar(a)
    ev = await a.tomar(i)
    assert await a.marcar_fallido(ev, "el destino respondió 500") == "FALLIDO"
    assert await a.tomar(i) is None  # todavía no le toca
    assert await a.vencidos() == []
    await sql(pool, "UPDATE social.evento_entrante SET proximo_intento = now() - interval '1 second' WHERE id = %s", i)
    assert await a.vencidos() == [i]
    await sql(pool, "UPDATE social.evento_entrante SET intentos = %s WHERE id = %s", MAX_INTENTOS - 1, i)
    ev = await a.tomar(i)
    assert await a.marcar_fallido(ev, "x" * 400) == "MUERTO"
    fallidos = await a.fallidos()
    assert fallidos[0]["id"] == i and fallidos[0]["intentos"] == MAX_INTENTOS and len(fallidos[0]["ultimo_error"]) == 300
    assert "hola" not in str(fallidos)
    assert await a.reintentar(i) is True and await a.reintentar(i) is False
    assert (await a.tomar(i)).intentos == 1


async def test_vencidos_trae_pendientes_viejos_y_colgados(pg):
    a, pool = pg
    viejo, _ = await guardar(a, "v")
    colgado, _ = await guardar(a, "c")
    nuevo, _ = await guardar(a, "n")
    await sql(pool, "UPDATE social.evento_entrante SET recibido_at = now() - interval '1 minute' WHERE id = %s", viejo)
    await a.tomar(colgado)
    await sql(pool, "UPDATE social.evento_entrante SET actualizado_at = now() - interval '5 minutes' WHERE id = %s", colgado)
    assert await a.vencidos() == [viejo, colgado]
    assert (await a.tomar(colgado)).intentos == 2
    assert nuevo not in await a.vencidos()


async def test_conteos_purga_y_salud(pg):
    a, pool = pg
    i, _ = await guardar(a, "a")
    j, _ = await guardar(a, "b")
    await a.tomar(i)
    await a.marcar_entregado(i)
    assert await a.conteos() == [{"instancia": "johan313", "estado": "ENTREGADO", "cantidad": 1},
                                 {"instancia": "johan313", "estado": "PENDIENTE", "cantidad": 1}]
    await sql(pool, "UPDATE social.evento_entrante SET entregado_at = now() - interval '4 days' WHERE id = %s", i)
    await sql(pool, "UPDATE social.evento_entrante SET estado = 'MUERTO', recibido_at = now() - interval '8 days' WHERE id = %s", j)
    assert await a.purgar() == 1
    assert (await sql(pool, "SELECT payload FROM social.evento_entrante WHERE id = %s", j))[0][0] is None
    assert await a.sano() is True
    await pool.close()
    assert await a.sano() is False
