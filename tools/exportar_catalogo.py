"""Genera app/catalogo.json a partir de la planilla (usa la lógica de fase0/generar_catalogo.py).

Uso: python tools/exportar_catalogo.py "<ruta a la planilla .xlsx>" catalogo.json
"""
import json
import sys
import tempfile
from pathlib import Path

for _base in (Path(__file__).resolve().parents[1], Path(__file__).resolve().parents[2]):
    if (_base / "fase0").is_dir():
        sys.path.insert(0, str(_base / "fase0"))
        break
import generar_catalogo as g  # noqa: E402

CORTOS = {"Cámara negativa": "CN", "Cámara positiva": "CP", "Cocina secundaria": "CS", "Cocina principal": "CC",
          "Depósito de secos": "DS", "Descartables": "DE", "Barra bar": "BB", "Barra resto": "BR",
          "Pre-frío": "PF", "Depósito bebidas c/ alcohol": "BA", "Depósito de bebidas": "DB", "Librería": "LI",
          "Depósito de limpieza": "LM", "Vajilla y utensilios": "VU"}
NOTAS = {"Cámara negativa": "Contá de izquierda a derecha", "Depósito de secos": "Contá de izquierda a derecha"}


def slug(texto):
    return g.normalizar(texto).replace("/", "").replace(" ", "-").replace("--", "-")


def main(planilla, salida, semana_planilla="2026-12-07"):
    with tempfile.TemporaryDirectory() as d:
        productos, notas, filas = g.main(planilla, Path(d) / "cat.xlsx")
    usados = {f["clave"] for f in filas}
    out_prod = {}
    for p in productos.values():
        if p["clave"] in usados:
            out_prod[p["id"]] = {"n": p["nombre"], "c": p["categoria"], "g": g.GRUPOS[p["categoria"]],
                                 "u": p["unidad_conteo"] or "unidad"}
            if p["presentacion"]:
                out_prod[p["id"]]["pc"] = p["presentacion"]
            if p["max_sug"] is not None:
                out_prod[p["id"]]["mn"], out_prod[p["id"]]["mx"] = p["min_sug"], p["max_sug"]
    areas = []
    for nombre in g.todas_las_areas():
        items = []
        for f in filas:
            if f["area"] != nombre:
                continue
            item = {"k": f"{productos[f['clave']]['id']}@{f['orden']}", "p": productos[f["clave"]]["id"],
                    "s": f["subzona"]}
            if g.es_numero(f["cantidad"]):
                item["ant"] = f["cantidad"]
            items.append(item)
        areas.append({"id": slug(nombre), "n": nombre, "corto": CORTOS[nombre], "nota": NOTAS.get(nombre, ""),
                      "items": items})
    data = {"version": 2, "semana_anterior": semana_planilla, "productos": out_prod, "areas": areas}
    Path(salida).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return data


if __name__ == "__main__":
    d = main(sys.argv[1], sys.argv[2])
    print(len(d["productos"]), "productos,", sum(len(a["items"]) for a in d["areas"]), "items en", len(d["areas"]), "áreas")
