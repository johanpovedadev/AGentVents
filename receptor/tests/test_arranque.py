"""Arranque: puerto ocupado o configuración incompleta = salida 78 (PM2 no reinicia en bucle)."""

import socket

import httpx

from receptor.__main__ import SALIDA_CONFIG, aviso_cartero, cargar_env, main, problemas, puerto_libre
from receptor.config import desde_entorno

RUTAS = '{"johan313": {"tenant_id": 1, "token": "' + "t" * 24 + '", "destino": "http://127.0.0.1:8099/x"}}'


def test_faltan_variables_o_rutas_malas_salen_con_78():
    assert main({}) == SALIDA_CONFIG
    assert main({"DATABASE_URL": "x", "RECEPTOR_RUTAS": '{"a": {}}'}) == SALIDA_CONFIG
    assert problemas(desde_entorno({"DATABASE_URL": "x"})) == ["RECEPTOR_RUTAS"]


def test_puerto_ocupado_sale_con_78():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        s.listen()
        puerto = s.getsockname()[1]
        assert puerto_libre(puerto) is False
        assert main({"DATABASE_URL": "x", "RECEPTOR_RUTAS": RUTAS, "RECEPTOR_PUERTO": str(puerto)}) == SALIDA_CONFIG


async def test_aviso_al_cartero_y_cartero_caido():
    assert aviso_cartero({}) is None
    llegados = []

    def manejar(req):
        llegados.append((req.url.path, req.headers.get("x-cartero"), req.read()))
        return httpx.Response(200)

    avisar = aviso_cartero({"CARTERO_URL": "http://cartero.test/", "CARTERO_TOKEN": "k"},
                           cliente=lambda: httpx.AsyncClient(transport=httpx.MockTransport(manejar)))
    await avisar(9, "johan313", "el destino respondió 500")
    assert llegados[0][0] == "/aviso" and llegados[0][1] == "k"
    assert b"johan313" in llegados[0][2] and b"id 9" in llegados[0][2]

    def caido(req):
        raise httpx.ConnectError("no", request=req)

    avisar2 = aviso_cartero({"CARTERO_URL": "http://cartero.test"},
                            cliente=lambda: httpx.AsyncClient(transport=httpx.MockTransport(caido)))
    await avisar2(1, "johan313", "x")  # no revienta


def test_cargar_env_respeta_lo_que_ya_esta(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text('# comentario\nDATABASE_URL="postgresql://de-archivo"\nREDIS_URL=redis://x\nsin_igual\n\nRECEPTOR_PUERTO=9\n', encoding="utf-8")
    env = cargar_env(str(f), {"RECEPTOR_PUERTO": "8110"})
    assert env == {"RECEPTOR_PUERTO": "8110", "DATABASE_URL": "postgresql://de-archivo", "REDIS_URL": "redis://x"}
    assert cargar_env(str(tmp_path / "no-existe"), {}) == {}
    # Sin argumentos lee el .env de la carpeta actual: aquí no hay rutas, así que sale con 78.
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("RECEPTOR_RUTAS", raising=False)
    assert main() == SALIDA_CONFIG
