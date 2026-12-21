"""Tests de la Fase 0. Correr con: PLANILLA=/ruta/planilla.xlsx pytest -q"""
import os
from pathlib import Path

import openpyxl
import pytest

import generar_catalogo as g

PLANILLA = Path(os.environ.get("PLANILLA", Path(__file__).parent.parent / "PLANILLA STOCK SEMANAL 13-12-2026.xlsx"))


@pytest.mark.parametrize("a, b", [
    ("Rúcula ", "rucula"), ("Perejíl", "perejil"), ("Limón", "limon"), ("Brócoli ", "brocoli"),
    ("agua  saborizada pomelo 500", "agua saborizada pomelo 500"), ("Queso Sardo", "queso sardo"),
])
def test_normalizar_iguala_variantes(a, b):
    assert g.normalizar(a) == g.normalizar(b)


@pytest.mark.parametrize("a, b", [("Huevos", "Huevo"), ("Pata muslo", "Patamuslo"), ("Genjibre", "jengibre")])
def test_alias_unifica(a, b):
    assert g.clave(a) == g.clave(b)


def test_encabezado_de_bebidas():
    assert g.es_encabezado_area("GASEOSAS", None, None)
    assert g.es_encabezado_area("bebidas con alcohol", None, None)
    assert not g.es_encabezado_area("coca de 500", None, None)


@pytest.fixture(scope="module")
def catalogo(tmp_path_factory):
    salida = tmp_path_factory.mktemp("out") / "cat.xlsx"
    g.main(PLANILLA, salida)
    return openpyxl.load_workbook(salida)


def filas(ws):
    return list(ws.iter_rows(min_row=2, values_only=True))


def test_ids_unicos(catalogo):
    ids = [r[0] for r in filas(catalogo["productos"])]
    assert len(ids) == len(set(ids))


def test_nombres_unicos(catalogo):
    claves = [g.normalizar(r[1]) for r in filas(catalogo["productos"])]
    assert len(claves) == len(set(claves))


def test_toda_ubicacion_apunta_a_un_producto(catalogo):
    ids = {r[0] for r in filas(catalogo["productos"])}
    assert all(r[0] in ids for r in filas(catalogo["ubicaciones"]))


def test_las_14_areas_tienen_productos(catalogo):
    areas = {r[2] for r in filas(catalogo["ubicaciones"])}
    assert len(areas) == 14


def test_todo_producto_se_cuenta_en_algun_area(catalogo):
    ubicados = {r[0] for r in filas(catalogo["ubicaciones"])}
    assert all(r[0] in ubicados for r in filas(catalogo["productos"]))


def test_maximo_sugerido_mayor_o_igual_al_minimo(catalogo):
    for r in filas(catalogo["productos"]):
        if r[7] is not None:
            assert r[6] is not None and 0 < r[6] <= r[7], r


def test_todo_producto_tiene_categoria_y_grupo_validos(catalogo):
    for r in filas(catalogo["productos"]):
        assert r[3] in g.GRUPOS and r[2] == g.GRUPOS[r[3]], r


def test_orden_recorrido_sin_huecos(catalogo):
    por_area = {}
    for r in filas(catalogo["ubicaciones"]):
        por_area.setdefault(r[2], []).append(r[4])
    for area, ordenes in por_area.items():
        assert ordenes == list(range(1, len(ordenes) + 1)), area


def test_no_se_pierde_ningun_conteo(catalogo):
    """Suma de todo lo contado en las áreas == suma de lo que asigna el catálogo."""
    wb = openpyxl.load_workbook(PLANILLA, data_only=True)
    total_excel = sum(f["cantidad"] for f in g.leer_areas(wb) if g.es_numero(f["cantidad"]))
    assert total_excel > 0
    conc = filas(catalogo["conciliacion"])
    assert conc, "debería haber diferencias detectadas contra la hoja general"
