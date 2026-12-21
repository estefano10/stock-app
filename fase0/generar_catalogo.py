"""Fase 0: genera el borrador del catálogo maestro a partir de la planilla semanal.

Uso: python generar_catalogo.py "PLANILLA STOCK SEMANAL 13-12-2026.xlsx" catalogo_borrador.xlsx
"""
import re
import sys
import unicodedata
from collections import Counter, OrderedDict, defaultdict

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

# --- Áreas: hoja del Excel -> (nombre, columna del producto (0=A), columna de la sub-zona o None)
AREAS = OrderedDict([
    ("CÁMARA NEGAT.", ("Cámara negativa", 2, 0)),
    ("CÁMARA POSIT.", ("Cámara positiva", 2, 0)),
    ("COCINA SECUND.", ("Cocina secundaria", 2, 0)),
    ("COCINA PRINCIP.", ("Cocina principal", 2, 0)),
    ("DEPÓ DE SECOS", ("Depósito de secos", 1, None)),
    ("DESCARTABLES", ("Descartables", 1, None)),
    ("BARRA BAR", ("Barra bar", 0, None)),
    ("BARRA RESTO", ("Barra resto", 0, None)),
    ("PRE-FRÍO", ("Pre-frío", 0, None)),
    ("DEPÓ BEBIDAS C ALC.", ("Depósito bebidas c/ alcohol", 0, None)),
    ("DEPÓ BEBIDAS", ("Depósito de bebidas", 0, None)),
    ("LIBRERIA", ("Librería", 0, None)),
])

# Áreas nuevas (no tenían hoja en el Excel) para los productos que nadie contaba
AREAS_NUEVAS = ["Depósito de limpieza", "Vajilla y utensilios"]
# Dónde se cuentan los productos que no estaban en ninguna hoja de área (por categoría)
AREA_POR_CATEGORIA = {
    "Limpieza": "Depósito de limpieza", "Vajilla y utensilios": "Vajilla y utensilios",
    "Verdulería": "Cámara positiva", "Fiambres y lácteos": "Cámara positiva", "Pollo": "Cámara negativa",
    "Carnes": "Cámara negativa", "Panificados": "Cámara negativa", "Almacén": "Depósito de secos",
    "Bebidas con alcohol": "Depósito bebidas c/ alcohol", "Vinos y espumantes": "Depósito bebidas c/ alcohol",
    "Librería": "Librería", "Descartables": "Descartables",
}
SUBZONA_AGREGADOS = "Agregados (ubicar)"


def todas_las_areas():
    return [a for a, _, _ in AREAS.values()] + AREAS_NUEVAS


GRUPOS = OrderedDict([
    ("Carnes", "Alimentos"), ("Empanadas", "Alimentos"), ("Pollo", "Alimentos"),
    ("Pescado", "Alimentos"), ("Fiambres y lácteos", "Alimentos"), ("Verdulería", "Alimentos"),
    ("Almacén", "Alimentos"), ("Panificados", "Alimentos"), ("Pastas", "Alimentos"),
    ("Helados", "Alimentos"), ("Elaborados", "Alimentos"),
    ("Gaseosas", "Bebidas"), ("Cerveza", "Bebidas"), ("Bebidas con alcohol", "Bebidas"),
    ("Vinos y espumantes", "Bebidas"),
    ("Descartables", "Insumos"), ("Librería", "Insumos"), ("Limpieza", "Insumos"),
    ("Vajilla y utensilios", "Insumos"),
])

# Encabezados de la hoja general -> categoría del catálogo
ENCABEZADOS_GENERAL = {
    "carnes": "Carnes", "empanadas": "Empanadas", "pollo": "Pollo", "pescado": "Pescado",
    "fiambres y lacteos": "Fiambres y lácteos", "verduleria": "Verdulería", "almacen": "Almacén",
    "panificados": "Panificados", "pastas": "Pastas", "helados": "Helados",
    "gaseosas": "Gaseosas", "cerveza": "Cerveza", "bebidas con alcohol": "Bebidas con alcohol",
    "vinos y espumantes": "Vinos y espumantes", "descartables": "Descartables",
    "liberia": "Librería", "limpieza": "Limpieza",
    # sub-secciones sin columna PEDIDO
    "vajilla": "Vajilla y utensilios", "productos para menu del personal": "Almacén",
    "merienda buffet": "Almacén", "bebidas nuevas": "Bebidas con alcohol",
}
ENCABEZADOS_AREA = {"gaseosas", "cerveza", "cervezas", "bebidas con alcohol", "vinos y espumantes"}

# Nombres distintos que son el mismo producto (clave normalizada -> clave normalizada canónica).
# Las tildes, mayúsculas y espacios ya se resuelven solos con normalizar().
ALIAS = {
    "huevos": "huevo", "pata muslo": "patamuslo", "papas noicette": "papas noisette",
    "cherry": "tomate cherry", "pimientos": "pimiento de cada color", "cebolla de verdeo": "verdeo",
    "genjibre": "jengibre", "berenjenas": "berenjena", "papa entera": "papa",
    "vodka sky saborizado apple": "vodka sky saborizado", "acetto": "aceto balsamico",
    "azucar": "azucar x kilo", "guantes de latex nitrilo negro": "guantes de nitrilo negro",
    "lentejas": "lentejas",
}

# Correcciones de ortografía para el nombre que se muestra (clave normalizada -> nombre)
NOMBRE_LINDO = {
    "empanads de carne salada": "Empanadas de carne salada",
    "beaileys": "Baileys", "shwepps pomelo lata": "Schweppes pomelo lata",
    "sheppes tonica lata": "Schweppes tónica lata", "sweppes tonica 1.5lts": "Schweppes tónica 1,5 L",
    "coca descartable 1.5ls": "Coca descartable 1,5 L", "sprite descartable 1.5lts": "Sprite descartable 1,5 L",
    "gin beafeaters": "Gin Beefeater", "johnie walker red": "Johnnie Walker Red",
    "johnie walker blue label": "Johnnie Walker Blue Label", "johnie walker black": "Johnnie Walker Black",
    "balantines finest": "Ballantine's Finest", "jagermaister": "Jägermeister",
    "veuvet cliqcuot magnum": "Veuve Clicquot magnum", "veuve clicquot": "Veuve Clicquot",
    "don perignon": "Dom Pérignon", "ron havana blco": "Ron Havana blanco",
    "ron habana dorado": "Ron Havana dorado", "vodka absolut ruspberry": "Vodka Absolut Raspberry",
    "trumpeter chardonay": "Trumpeter Chardonnay", "latitud 33 chardonay": "Latitud 33 Chardonnay",
    "terrazas chardonay": "Terrazas Chardonnay", "escencia de vainilla": "Esencia de vainilla",
    "arbejas": "Arvejas", "platsul crema para quemaduras ( importante)": "Platsul crema para quemaduras",
    "botiquin primeros auxillios": "Botiquín primeros auxilios", "cinta scoth grande": "Cinta scotch grande",
    "pueré de batata": "Puré de batata", "pueré de batata": "Puré de batata", "puere de batata": "Puré de batata",
    "azucar impalpablle": "Azúcar impalpable", "choccolate blanco en barra": "Chocolate blanco en barra",
    "pinza de precision": "Pinza de precisión", "respuesto para balde de mopa,escurridor": "Repuesto balde de mopa / escurridor",
    "beffetear pink": "Beefeater Pink", "amarulla": "Amarula", "cachaca": "Cachaça",
    "agua saborizada pomelo 500": "Agua sab. pomelo 500", "patagonia ipa 24/7 710": "Patagonia IPA 24/7 710",
    "arroz de risotto": "Arroz de risotto", "arroz de paella": "Arroz de paella",
    "oregano": "Orégano", "te": "Té", "mani": "Maní", "curcuma": "Cúrcuma", "ricota": "Ricota",
    "jabon blanco": "Jabón blanco", "jabon liquido para banos": "Jabón líquido para baños",
    "destapa canerias": "Destapacañerías", "semolin": "Semolín", "humo liquido": "Humo líquido",
    "cheddar liquido": "Cheddar líquido", "salmon rosado": "Salmón rosado", "pulpa de salmon": "Pulpa de salmón",
    "camaron pelado": "Camarón pelado", "canelon de salmon": "Canelón de salmón", "azucar x kilo": "Azúcar x kilo",
    "pulpa de maracuya": "Pulpa de maracuyá", "cafayate rose": "Cafayate rosé", "limon": "Limón",
    "calabacin": "Calabacín", "brocoli": "Brócoli", "rucula": "Rúcula", "zuchini": "Zucchini",
    "lentejas": "Lentejas", "pollo entero": "Pollo entero", "pimenton dulce": "Pimentón dulce",
    "gelatina s sabor": "Gelatina sin sabor", "aji molido": "Ají molido",
}

# Cuando un producto aparece dos veces en la hoja general, en qué categoría queda
CATEGORIA_FORZADA = {"huevo": "Almacén"}

# Productos que se cuentan en las áreas pero no están en la hoja general: categoría propuesta
CATEGORIA_NUEVOS = {
    "pan de campo": "Panificados", "focaccia": "Panificados", "pan de campo feteado": "Panificados",
    "beagle": "Panificados", "salsas": "Elaborados", "papa": "Verdulería", "tomate": "Verdulería",
    "salmon": "Pescado", "salmon curado": "Pescado", "discos de empanadas": "Empanadas",
    "tapas p/ empanadas": "Empanadas", "alcaparras": "Almacén", "aji molido": "Almacén",
    "pimenton": "Almacén", "mostaza": "Almacén", "mayonesa": "Almacén", "leche": "Almacén",
    "aceite": "Almacén", "harina 0000": "Almacén", "huevo": "Almacén", "dulce de leche": "Almacén",
    "pollo rebozado": "Pollo", "pollo p/caesar": "Pollo", "hamburguesa p/personal": "Carnes",
    "baston de muzzarella": "Elaborados", "aros de cebolla": "Elaborados",
    "arroz de risotto": "Almacén", "arroz de paella": "Almacén", "papas precocidas": "Elaborados",
    "cafayate rose": "Vinos y espumantes", "guantes de nitrilo negro": "Limpieza",
    "cortante para panaderia tipo hoja de afeitar": "Vajilla y utensilios",
    "manopla para horno": "Vajilla y utensilios",
}

# Dudas puntuales para que las conteste cocina
DUDAS = {
    "salsas": "¿Qué salsas son? Conviene un producto por salsa o pasarlo a Elaborados.",
    "salmon": "En Cocina principal dice 'Salmón' a secas: ¿es Salmón rosado, Pulpa de salmón u otro?",
    "tomate": "¿'Tomate' es el mismo que 'Tomate perita'? Si es así, se unifican.",
    "papa": "Unifiqué 'Papa entera' (Cámara positiva) con 'papa' de la hoja general. Confirmar.",
    "leche": "Se cuenta en LTS en Depósito de secos y Cocina, pero la hoja general dice 'unidad'. ¿Cuál es?",
    "aceto balsamico": "Unifiqué 'Acetto' (Cocina principal) con 'Aceto balsámico'. Confirmar.",
    "azucar x kilo": "Unifiqué 'Azucar' (Cocina principal) con 'Azucar x kilo'. Confirmar.",
    "dulce de leche": "En Cocina principal dice 'Dulce de leche' a secas: ¿común o repostero?",
    "huevo": "Estaba dos veces en la hoja general (Verdulería y Almacén): lo dejé solo en Almacén.",
    "aceitunas negras": "Estaba dos veces en la hoja general: quedó una sola fila.",
    "carne molida": "Estaba en Carnes y en 'Menú del personal': quedó una sola fila.",
    "lentejas": "Estaba en Almacén y en 'Menú del personal': quedó una sola fila.",
    "cafayate dulce": "No se cuenta en ningún área. ¿Es el mismo que 'Cafayate rosé' (que sí se cuenta)?",
    "pimiento de cada color": "Se cuenta todo junto como 'Pimientos'. ¿Se separa por color?",
    "vodka sky saborizado": "En las barras dice 'saborizado apple'. ¿Hay otros sabores?",
    "arroz de risotto": "¿Es arroz crudo (Almacén) o ya cocido (Elaborados)?",
    "arroz de paella": "¿Es arroz crudo (Almacén) o ya cocido (Elaborados)?",
    "guantes de nitrilo negro": "Se cuenta en Librería pero la hoja general lo tiene en Limpieza. Lo dejé en Limpieza.",
}


MOTIVOS = {
    "gin brighton": "La fórmula suma la celda de 'Gin Bombay' (bebidas se suman por posición de celda)",
    "gin koyayin": "La fórmula suma la celda de 'Gin Gordon'",
    "apalma": "La fórmula suma la celda de 'Gin Tanqueray' en Depósito c/ alcohol",
    "latitud cabernet": "La fórmula suma la celda de 'Latitud 33 Malbec'",
    "trumpeter malbec- syrah": "La fórmula suma la celda de 'Latitud cabernet' en Depósito c/ alcohol",
    "cafayate dulce": "La fórmula suma la celda de 'Cafayate rosé'",
    "mumm": "La fórmula suma la celda de 'Du extra brut' en Barra resto",
    "du extra brut": "La fórmula suma la celda de 'Veuve Clicquot' en Barra resto",
}


def normalizar(texto):
    """'  Perejíl ' -> 'perejil'. Clave para comparar nombres."""
    if texto is None:
        return ""
    t = unicodedata.normalize("NFKD", str(texto))
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = re.sub(r"\s+", " ", t).strip().lower()
    return t


def clave(texto):
    k = normalizar(texto)
    return ALIAS.get(k, k)


def nombre_mostrar(original):
    k = normalizar(original)
    if k in NOMBRE_LINDO:
        return NOMBRE_LINDO[k]
    t = re.sub(r"\s+", " ", str(original)).strip()
    if t.isupper() and len(t) > 4:  # 'AZUCAR NEGRA' -> 'Azucar negra'
        t = t.capitalize()
    return t[0].upper() + t[1:] if t else t


def unidad_norm(u):
    u = normalizar(u)
    if not u:
        return ""
    if u.startswith("unidad"):
        return "unidad"
    return {"lts": "litro", "lt": "litro", "paq.": "paquete", "porcion x 6uni.": "porción x 6",
            "porcion x 250grs": "porción x 250 g", "lata x 800grs": "lata 800 g"}.get(u, u)


def es_encabezado_area(nombre, unidad, cantidad):
    return normalizar(nombre) in ENCABEZADOS_AREA and cantidad is None


def es_numero(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def leer_general(wb_f, wb_v):
    ws_f, ws_v = wb_f.worksheets[0], wb_v.worksheets[0]
    filas = []
    categoria = None
    for i in range(5, ws_f.max_row + 1):
        nombre = ws_f.cell(i, 1).value
        if nombre is None or not str(nombre).strip():
            continue
        k = normalizar(nombre)
        if k in ENCABEZADOS_GENERAL:
            categoria = ENCABEZADOS_GENERAL[k]
            continue
        filas.append({
            "fila": i, "nombre": nombre, "categoria": categoria,
            "unidad": ws_f.cell(i, 3).value, "pedido": ws_f.cell(i, 5).value,
            "total_excel": ws_v.cell(i, 2).value, "venta_semanal": ws_v.cell(i, 4).value,
        })
    return filas


def leer_areas(wb_v):
    filas = []
    for hoja, (area, col, col_sub) in AREAS.items():
        ws = wb_v[hoja]
        subzona = ""
        orden = 0
        for i, r in enumerate(ws.iter_rows(min_row=3, values_only=True), start=3):
            if col_sub is not None and r[col_sub]:
                subzona = re.sub(r"\s+", " ", str(r[col_sub])).strip().capitalize().replace("Frezzer", "Freezer")
            nombre = r[col] if col < len(r) else None
            if nombre is None or not str(nombre).strip():
                continue
            unidad = r[col + 1] if col + 1 < len(r) else None
            cantidad = r[col + 2] if col + 2 < len(r) else None
            if es_encabezado_area(nombre, unidad, cantidad):
                continue
            orden += 1
            filas.append({"hoja": hoja, "area": area, "fila": i, "subzona": subzona, "orden": orden,
                          "nombre": nombre, "unidad": unidad, "cantidad": cantidad})
    return filas


def construir(general, areas):
    productos = OrderedDict()  # clave -> dict
    notas = defaultdict(list)

    def alta(k, nombre, categoria, unidad, origen):
        productos[k] = {"clave": k, "nombre": nombre_mostrar(nombre), "categoria": categoria,
                        "unidades": Counter(), "unidad_general": unidad_norm(unidad), "pedido": None,
                        "origen": origen, "nombres_excel": OrderedDict(), "total_excel": 0.0,
                        "en_general": origen == "hoja general"}

    for f in general:
        k = clave(f["nombre"])
        if k in productos:  # duplicado dentro de la hoja general
            if f["pedido"] and not productos[k]["pedido"]:
                productos[k]["pedido"] = f["pedido"]
            if es_numero(f["total_excel"]):
                productos[k]["total_excel_dup"] = f["total_excel"]
            continue
        alta(k, f["nombre"], CATEGORIA_FORZADA.get(k, f["categoria"]), f["unidad"], "hoja general")
        p = productos[k]
        p["pedido"] = f["pedido"]
        p["total_excel"] = f["total_excel"] if es_numero(f["total_excel"]) else 0
        p["nombres_excel"][str(f["nombre"])] = "general"

    for f in areas:
        k = clave(f["nombre"])
        if k not in productos:
            alta(k, f["nombre"], CATEGORIA_NUEVOS.get(k, "Elaborados"), None, "solo en áreas")
        p = productos[k]
        if f["unidad"]:
            p["unidades"][unidad_norm(f["unidad"])] += 1
        p["nombres_excel"].setdefault(str(f["nombre"]), f["area"])
        f["clave"] = k

    # ids por categoría: CAR-001, VER-012...
    prefijos = {}
    for cat in GRUPOS:
        base = normalizar(cat).replace(" ", "")[:3].upper()
        while base in prefijos.values():
            base = base[:2] + normalizar(cat).split()[-1][0].upper()
        prefijos[cat] = base
    contador = Counter()
    for cat in GRUPOS:
        for p in productos.values():
            if p["categoria"] == cat:
                contador[cat] += 1
                p["id"] = f"{prefijos[cat]}-{contador[cat]:03d}"

    # unidad de conteo: la más usada en las áreas, si no la de la hoja general
    for p in productos.values():
        p["unidad_conteo"] = p["unidades"].most_common(1)[0][0] if p["unidades"] else (p["unidad_general"] or "")
        if p["categoria"] in ("Bebidas con alcohol", "Vinos y espumantes", "Gaseosas", "Cerveza"):
            p["unidad_conteo"] = "botella" if p["categoria"] in ("Bebidas con alcohol", "Vinos y espumantes") else "unidad"
        if not p["unidad_conteo"]:
            notas[p["clave"]].append("Falta la unidad de conteo.")
        if p["unidad_general"] and p["unidades"] and p["unidad_general"] not in p["unidades"] \
                and p["categoria"] not in ("Bebidas con alcohol", "Vinos y espumantes"):
            notas[p["clave"]].append(f"Unidad distinta: hoja general '{p['unidad_general']}' vs áreas '{', '.join(p['unidades'])}'.")
        p["presentacion"], p["min_sug"], p["max_sug"] = sugerir_compra(p)
        if len(p["nombres_excel"]) > 1:
            variantes = [n.strip() for n in p["nombres_excel"]]
            if len({v for v in variantes}) > 1:
                notas[p["clave"]].append("Unifica: " + " / ".join(f"'{v}'" for v in dict.fromkeys(variantes)))
        if p["clave"] in DUDAS:
            notas[p["clave"]].append(DUDAS[p["clave"]])
        if p["origen"] == "solo en áreas":
            notas[p["clave"]].append(f"No estaba en la hoja general: categoría propuesta '{p['categoria']}'.")
    return productos, notas


def sugerir_compra(p):
    """Devuelve (presentación de compra en texto libre, stock mínimo sugerido, stock máximo sugerido).

    El máximo sugerido sale de lo que había + lo que se pidió en la planilla, solo cuando el pedido
    está en la misma unidad en la que se cuenta. Es una sugerencia: el encargado decide.
    """
    ped = p.get("pedido")
    total = p.get("total_excel") or 0
    n, u = None, None
    if es_numero(ped):
        n = float(ped)
    elif isinstance(ped, str):
        m = re.match(r"\s*([\d.,]+)?\s*([A-Za-zÁÉÍÓÚáéíóú]+)?", ped)
        if m and m.group(1):
            n = float(m.group(1).replace(",", "."))
        if m and m.group(2):
            u = normalizar(m.group(2)).rstrip("s")
            u = {"cajon": "cajón", "unidade": "unidad", "lt": "litro"}.get(u, u)
    presentacion = ""
    if u and u not in (p["unidad_conteo"], "unidad", "kg", "litro", "botella"):
        presentacion = u  # ej. horma, cajón, pack: a completar cuánto trae
        n = None
    if n is None:
        return presentacion, None, None
    maximo = round(total + n, 1)
    if maximo <= 0:
        return presentacion, None, None
    return presentacion, round(maximo * 0.3, 1), maximo


def asignar_sin_area(productos, areas):
    """Agrega una ubicación a los productos que no se contaban en ningún área."""
    contados = {f["clave"] for f in areas}
    ultimo = Counter()
    for f in areas:
        ultimo[f["area"]] = max(ultimo[f["area"]], f["orden"])
    nuevas = []
    for p in sorted(productos.values(), key=lambda x: x["id"]):
        if p["clave"] in contados:
            continue
        area = AREA_POR_CATEGORIA.get(p["categoria"], "Depósito de secos")
        ultimo[area] += 1
        nuevas.append({"hoja": None, "area": area, "fila": None, "subzona": SUBZONA_AGREGADOS,
                       "orden": ultimo[area], "nombre": p["nombre"], "unidad": None, "cantidad": None,
                       "clave": p["clave"]})
        if not p["unidad_conteo"]:
            p["unidad_conteo"] = "unidad"
    orden_areas = todas_las_areas()
    todas = areas + nuevas
    todas.sort(key=lambda f: (orden_areas.index(f["area"]), f["orden"]))
    return todas, len(nuevas)


def escribir(productos, notas, areas, general, salida):
    wb = openpyxl.Workbook()
    head = Font(bold=True, color="FFFFFF")
    fill = PatternFill("solid", fgColor="1F6F6B")
    amarillo = PatternFill("solid", fgColor="FFF2B3")

    def hoja(ws, columnas, anchos):
        ws.append(columnas)
        for c, w in zip(ws[1], anchos):
            c.font, c.fill = head, fill
            ws.column_dimensions[c.column_letter].width = w
        ws.freeze_panes = "A2"

    # 1. productos
    ws = wb.active
    ws.title = "productos"
    hoja(ws, ["id", "nombre", "grupo", "categoria", "unidad_conteo", "presentacion_compra",
              "stock_min_sugerido", "stock_max_sugerido", "activo", "revisar", "nombres_en_excel"],
         [10, 34, 11, 20, 14, 18, 12, 12, 8, 70, 50])
    orden_cat = list(GRUPOS)
    lista = sorted(productos.values(), key=lambda p: p["id"])
    lista.sort(key=lambda p: orden_cat.index(p["categoria"]))
    for p in lista:
        ws.append([p["id"], p["nombre"], GRUPOS[p["categoria"]], p["categoria"], p["unidad_conteo"],
                   p["presentacion"], p["min_sug"], p["max_sug"], "SI", " ".join(notas.get(p["clave"], [])),
                   " | ".join(n.strip() for n in p["nombres_excel"])])
        row = ws.max_row
        if notas.get(p["clave"]):
            ws.cell(row, 10).fill = amarillo
        ws.cell(row, 10).alignment = Alignment(wrap_text=True, vertical="top")
    dv = DataValidation(type="list", formula1='"SI,NO"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f"I2:I{ws.max_row}")
    dv2 = DataValidation(type="list", formula1="=categorias!$A$2:$A$%d" % (len(GRUPOS) + 1))
    ws.add_data_validation(dv2)
    dv2.add(f"D2:D{ws.max_row}")
    ws.auto_filter.ref = ws.dimensions

    # 2. ubicaciones (producto-área), en orden de recorrido
    ws = wb.create_sheet("ubicaciones")
    hoja(ws, ["producto_id", "nombre", "area", "subzona", "orden_recorrido", "nombre_en_excel"],
         [11, 34, 26, 22, 15, 34])
    for f in areas:
        p = productos[f["clave"]]
        ws.append([p["id"], p["nombre"], f["area"], f["subzona"], f["orden"], str(f["nombre"]).strip()])
    ws.auto_filter.ref = ws.dimensions

    # 3. agregados: productos que nadie contaba y ahora tienen área
    ws = wb.create_sheet("agregados")
    hoja(ws, ["producto_id", "nombre", "categoria", "area"], [11, 40, 20, 28])
    for f in areas:
        if f["subzona"] == SUBZONA_AGREGADOS:
            p = productos[f["clave"]]
            ws.append([p["id"], p["nombre"], p["categoria"], f["area"]])

    # 4. conciliación: total que suma el catálogo vs el que calculó el Excel
    ws = wb.create_sheet("conciliacion")
    hoja(ws, ["producto_id", "nombre", "total_excel (SUMIF)", "total_catalogo", "diferencia", "motivo"],
         [11, 34, 18, 15, 11, 60])
    totales = defaultdict(float)
    for f in areas:
        if es_numero(f["cantidad"]):
            totales[f["clave"]] += f["cantidad"]
    for p in lista:
        te = p["total_excel"] or 0
        tc = round(totales.get(p["clave"], 0), 3)
        if p["en_general"] and abs(te - tc) > 0.001:
            motivo = MOTIVOS.get(p["clave"], "Se contaba en un área que la fórmula no mira, o con otro nombre")
            ws.append([p["id"], p["nombre"], te, tc, round(tc - te, 3), motivo])
        elif not p["en_general"] and tc:
            ws.append([p["id"], p["nombre"], None, tc, tc, "Se cuenta pero no tenía fila en la hoja general"])

    # 5. categorías y grupos
    ws = wb.create_sheet("categorias")
    hoja(ws, ["categoria", "grupo", "prefijo_id"], [22, 12, 11])
    for cat, g in GRUPOS.items():
        ws.append([cat, g, next(p["id"][:3] for p in lista if p["categoria"] == cat) if any(
            p["categoria"] == cat for p in lista) else ""])

    # 6. áreas
    ws = wb.create_sheet("areas")
    hoja(ws, ["orden", "area", "hoja_excel"], [7, 28, 22])
    hojas = {a: h for h, (a, _, _) in AREAS.items()}
    for i, a in enumerate(todas_las_areas(), 1):
        ws.append([i, a, hojas.get(a, "(nueva)")])

    wb.save(salida)


def main(entrada, salida):
    wb_f = openpyxl.load_workbook(entrada)
    wb_v = openpyxl.load_workbook(entrada, data_only=True)
    general = leer_general(wb_f, wb_v)
    areas = leer_areas(wb_v)
    productos, notas = construir(general, areas)
    areas, _ = asignar_sin_area(productos, areas)
    escribir(productos, notas, areas, general, salida)
    return productos, notas, areas


if __name__ == "__main__":
    productos, notas, areas = main(sys.argv[1], sys.argv[2])
    print(f"{len(productos)} productos, {len(areas)} ubicaciones, {sum(1 for n in notas.values() if n)} a revisar")
