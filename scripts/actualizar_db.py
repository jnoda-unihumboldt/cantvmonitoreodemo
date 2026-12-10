"""
Script para procesar los archivos Excel de GPON, Plan POA 2026 y Avance OLT
y enviar los datos a una base de datos PostgreSQL (Neon.tech).

Configuración de conexión:
    Se usa la variable de entorno DATABASE_URL (connection string de Neon.tech).
    Ejemplo: DATABASE_URL=postgresql://user:pass@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require

    Alternativa legacy (si no hay DATABASE_URL):
    PG_HOST, PG_PORT, PG_DATABASE, PG_USER, PG_PASSWORD

Lógica de carga (siempre TRUNCATE + INSERT para que la BD coincida con los TXT de prueba):
    - gpon_historico: TRUNCATE + INSERT.
    - avance_olt:     TRUNCATE + INSERT.
    - plan_poa_2026:  TRUNCATE + INSERT.

Los valores nulos o vacíos del Excel se envían como NULL a Postgres para no generar errores.

Uso:
    python actualizar_db.py [--preview] [--output-dir DIR]

Los archivos Excel se leen desde:
    scripts/archivos_excel/GPON 2021-2026.xlsx
    scripts/archivos_excel/Plan POA 2026.xlsx
    scripts/archivos_excel/Avance OLT.xlsx

Requisitos:
    pip install -r requirements.txt
"""

import argparse
import os
import re
import sys
import unicodedata
from datetime import datetime

import openpyxl
from psycopg2.extras import execute_values
import psycopg2
from dotenv import load_dotenv

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
EXCEL_DIR = os.path.join(SCRIPT_DIR, "archivos_excel")
PRUEBA_TXT_DIR = os.path.join(SCRIPT_DIR, "prueba_txt")

# Cargar .env desde la raíz del proyecto
load_dotenv(os.path.join(os.path.dirname(SCRIPT_DIR), ".env"))

# Filas maximas a leer por hoja (Excel permite hasta 1_048_576; leer todas)
EXCEL_MAX_ROWS = 1_048_576

EXCEL_FILES = {
    "gpon": os.path.join(EXCEL_DIR, "GPON 2021-2026.xlsx"),
    "poa": os.path.join(EXCEL_DIR, "Plan POA 2026.xlsx"),
    "olt": os.path.join(EXCEL_DIR, "Avance OLT.xlsx"),
}

# Configuración de conexión PostgreSQL (Neon.tech via DATABASE_URL o legacy env vars)
DATABASE_URL = os.getenv("DATABASE_URL", "")

DB_CONFIG = {
    "host": os.getenv("PGHOST") or os.getenv("PG_HOST", "127.0.0.1"),
    "port": os.getenv("PGPORT") or os.getenv("PG_PORT", "5432"),
    "dbname": os.getenv("PGDATABASE") or os.getenv("PG_DATABASE", "db_gpon"),
    "user": os.getenv("PGUSER") or os.getenv("PG_USER", "postgres"),
    "password": os.getenv("PGPASSWORD") or os.getenv("PG_PASSWORD", ""),
}

# Add sslmode for Neon Tech if not using DATABASE_URL
if os.getenv("PGSSLMODE"):
    DB_CONFIG["sslmode"] = os.getenv("PGSSLMODE")
elif "neon.tech" in DB_CONFIG["host"]:
    DB_CONFIG["sslmode"] = "require"


def normalize_header(h: str) -> str:
    if h is None:
        return ""
    s = str(h).strip().lower()
    s = re.sub(r"\s+", " ", s)
    s = "".join(c for c in s if ord(c) < 128 or c in "áéíóúñ")
    return s


def header_to_column_name(header: str) -> str:
    """Convierte texto de encabezado Excel a nombre de columna valido para Postgres (snake_case)."""
    if not header or not str(header).strip():
        return ""
    s = str(header).strip().lower()
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "_", s)
    s = s.strip("_")
    if not s:
        return ""
    if s[0].isdigit():
        s = "col_" + s
    return s[:63]


def _header_row_to_columns(header_row: list) -> list[str]:
    """Obtiene lista de nombres de columna unicos a partir de la fila de encabezados (todas las columnas).
    Las columnas de índice (N, No, #, etc.) se reemplazan por un nombre neutro para que no se
    confundan con datos reales en la base de datos."""
    seen: dict[str, int] = {}
    columns = []
    for i, cell in enumerate(header_row):
        raw = str(cell or "").strip()
        name = header_to_column_name(raw)
        if not name:
            name = f"col_{i}"
        # Si el encabezado parece columna índice, usar nombre neutro para no enviarlo como dato relevante
        if _header_looks_like_index(normalize_header_slug(raw)):
            name = f"_idx_{i}"
        if name in seen:
            seen[name] += 1
            name = f"{name}_{seen[name]}"
        else:
            seen[name] = 1
        columns.append(name)
    return columns


def normalize_header_slug(h: str) -> str:
    """Normaliza y quita tildes para comparar encabezados (evita fallos por acentos en Excel)."""
    s = normalize_header(h)
    if not s:
        return ""
    nfd = unicodedata.normalize("NFD", s)
    return "".join(c for c in nfd if unicodedata.category(c) != "Mn")


def find_col(headers: list, names: list[str]) -> int:
    normalized = [normalize_header(h) for h in headers]
    for name in names:
        n = normalize_header(name)
        for i, h in enumerate(normalized):
            if h == n or (n in h) or (h in n):
                return i
    return -1


def _header_looks_like_index(h: str) -> bool:
    """True si el encabezado parece columna de indice (N, No, #, 1, 2...) para no usarla como dato."""
    if not h or len(h) > 15:
        return False
    if h in ("n", "no", "no.", "#", "nro", "nr", "num", "numero", "nº", "n."):
        return True
    if len(h) <= 3 and h.isdigit():
        return True
    return False


def find_col_exact(headers: list, names: list[str]) -> int:
    """Coincide solo si la celda es exacta (evita columnas indice 1,2,3). Compara sin tildes."""
    normalized = [normalize_header_slug(h) for h in headers]
    names_norm = [normalize_header_slug(n) for n in names]
    for i, h in enumerate(normalized):
        if not h:
            continue
        if _header_looks_like_index(h):
            continue
        for n in names_norm:
            if h == n:
                return i
    return -1


def clean_str(val) -> str | None:
    if val is None or str(val).strip() == "":
        return None
    return str(val).strip()


def clean_int(val) -> int | None:
    if val is None or str(val).strip() == "":
        return None
    try:
        return int(float(str(val).replace(",", "")))
    except (ValueError, TypeError):
        return None


def parse_date(val) -> str | None:
    """Convierte cualquier valor de celda Excel a fecha ISO YYYY-MM-DD para PostgreSQL.

    Casos que maneja:
      - datetime / date de openpyxl  -> formatea directo sin hora residual.
      - Texto numerico estandar       -> prueba varios formatos con strptime.
      - Texto con mes en espanol      -> extrae el PRIMER mes + anio y devuelve
        el dia 1 de ese mes. Soporta rangos ('MAY/JUL/NOV 2024' -> 2024-05-01),
        nombres pegados ('JULIO2024') y typos comunes ('MAY0 2024').
    """
    if val is None or str(val).strip() == "":
        return None

    # Caso 1: objeto datetime / date de Python (openpyxl lo entrega asi)
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d")
    if hasattr(val, "year") and not isinstance(val, (int, float)):
        return val.strftime("%Y-%m-%d")

    s = str(val).strip()
    if not s:
        return None

    # Caso 2: formatos numericos estandar
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass

    # Caso 3: texto en espanol (ej: "ENERO 2026", "MAY/JUL 2024", "JULIO2024")
    _MESES = {
        "enero": 1,   "ene": 1,
        "febrero": 2, "feb": 2,
        "marzo": 3,   "mar": 3,
        "abril": 4,   "abr": 4,
        "mayo": 5,    "may": 5, "may0": 5,   # typo frecuente
        "junio": 6,   "jun": 6,
        "julio": 7,   "jul": 7,
        "agosto": 8,  "ago": 8, "agos": 8,
        "septiembre": 9, "sep": 9, "set": 9,
        "octubre": 10,   "oct": 10,
        "noviembre": 11, "nov": 11,
        "diciembre": 12, "dic": 12,
    }
    import unicodedata as _ud
    s_norm = _ud.normalize("NFD", s.lower())
    s_norm = "".join(c for c in s_norm if _ud.category(c) != "Mn")
    # Separar letra/digito pegados: 'julio2024' -> 'julio 2024'
    s_norm = re.sub(r"([a-z])(\d)", r"\1 \2", s_norm)
    s_norm = re.sub(r"(\d)([a-z])", r"\1 \2", s_norm)

    year_match = re.search(r"\b(20\d{2}|19\d{2})\b", s_norm)
    if not year_match:
        return None
    year = int(year_match.group(1))

    # Primer mes que aparezca en el string (para rangos usa el mes mas temprano)
    month_num = None
    first_pos = len(s_norm) + 1
    for nombre, num in _MESES.items():
        m = re.search(r"(?<![a-z])" + re.escape(nombre) + r"(?![a-z])", s_norm)
        if m and m.start() < first_pos:
            first_pos = m.start()
            month_num = num

    if month_num is None:
        return None
    return f"{year:04d}-{month_num:02d}-01"


def safe_for_postgres(val) -> str | int | None:
    """Convierte valores inválidos a None para que Postgres reciba NULL (evita error en INSERT)."""
    if val is None:
        return None
    if isinstance(val, str):
        if not val.strip():
            return None
        return val
    if isinstance(val, float) and val != val:  # NaN
        return None
    if isinstance(val, float):
        try:
            return int(val) if val == int(val) else val
        except (OverflowError, ValueError):
            return None
    return val


# ─── GPON 2021-2026.xlsx ────────────────────────────────────────────────────
# Columnas: region, estado, codigo de la central, central, Sub-modalidad, año entrega,
# puertos certificados, mes #, odn, fecha de publicacion de ggpm informa, estatus
GPON_COLUMNS = [
    "region", "estado", "codigo_central", "central",
    "sub_modalidad", "anio_entrega", "puertos_certificados",
    "mes_numero", "odn", "fecha_publicacion_ggpm", "estatus",
]
GPON_HEADER_NAMES = [
    ("region", ["region", "región", "region "]),
    ("estado", ["estado"]),
    ("codigo_central", ["codigo de la central", "código de la central", "codigo central", "cod. central", "codigo"]),
    ("central", ["central", "nombre central", "central "]),
    ("sub_modalidad", ["sub-modalidad", "sub modalidad", "submodalidad"]),
    ("anio_entrega", ["año entrega", "anio entrega", "año de entrega", "ano entrega", "año"]),
    ("puertos_certificados", ["puertos certificados", "puertos cert.", "puertos"]),
    ("mes_numero", ["mes #", "mes numero", "mes número", "mes", "mes#"]),
    ("odn", ["odn", "odn "]),
    ("fecha_publicacion_ggpm", ["fecha de publicacion de ggpm informa", "fecha de publicación de ggpm informa", "fecha publicacion ggpm", "fecha ggpm", "fecha publicacion"]),
    ("estatus", ["estatus", "status"]),
]


def _cell_looks_numeric(cell) -> bool:
    """True si la celda parece un numero (evita usar una fila de datos como encabezado)."""
    if cell is None:
        return False
    s = str(cell).strip()
    if not s:
        return False
    if s.isdigit():
        return True
    try:
        float(s.replace(",", "."))
        return True
    except ValueError:
        return False


def _find_gpon_header_row(rows_iter: list) -> int:
    """
    Busca la fila donde empieza la tabla GPON: la que tiene los encabezados exactos
    en celdas propias. Descarta filas donde las celdas sean numeros o donde la
    siguiente fila (datos) tenga numeros en columnas de texto (region, central, etc.).
    """
    required = [
        ("region", ["region", "región", "region "]),
        ("estado", ["estado"]),
        ("codigo_central", ["codigo de la central", "código de la central", "codigo central", "cod. central", "codigo"]),
        ("central", ["central", "nombre central", "central "]),
        ("anio_entrega", ["año entrega", "anio entrega", "año de entrega", "ano entrega", "año"]),
        ("odn", ["odn", "odn "]),
        ("puertos_certificados", ["puertos certificados", "puertos cert.", "puertos"]),
    ]
    for idx, row in enumerate(rows_iter):
        if not row:
            continue
        row_list = list(row)
        header_candidates = [str(c or "").strip() for c in row_list]
        if not any(header_candidates):
            continue
        key_to_idx: dict[str, int] = {}
        all_found = True
        for key, names in required:
            i = find_col_exact(header_candidates, names)
            if i < 0:
                all_found = False
                break
            key_to_idx[key] = i
        if not all_found:
            continue
        if len(set(key_to_idx.values())) != len(key_to_idx):
            continue
        for i in key_to_idx.values():
            if i < len(row_list) and _cell_looks_numeric(row_list[i]):
                all_found = False
                break
        if not all_found:
            continue
        if idx + 1 >= len(rows_iter):
            return idx
        first_data_row = list(rows_iter[idx + 1])
        non_empty_text = 0
        for key in ("region", "estado", "codigo_central", "central", "odn"):
            i = key_to_idx.get(key, -1)
            if i < 0 or i >= len(first_data_row):
                continue
            val = first_data_row[i]
            if val is None or str(val).strip() == "":
                continue
            if _cell_looks_numeric(val):
                continue
            non_empty_text += 1
        if non_empty_text == 0:
            continue
        return idx
    return -1


# Nombres snake_case de las columnas de fecha e int en gpon_historico.
_GPON_DATE_COLUMNS = {
    "fecha_de_publicacion_de_ggpm_informa",
    "fecha_de_publicacion",
    "fecha_publicacion",
    "fecha_ggpm",
}
_GPON_INT_COLUMNS = {
    "puertos_certificados",
    "puertos",
    "mes_numero",
    "ano_entrega",
    "anio_entrega",
}


def parse_gpon_sheet(ws) -> tuple[list[dict], list[str]]:
    """Devuelve (lista de filas, lista de nombres de columnas en orden). Lee TODAS las columnas del Excel."""
    rows_iter = list(ws.iter_rows(min_row=1, max_row=EXCEL_MAX_ROWS, values_only=True))
    if len(rows_iter) < 2:
        return [], []
    header_idx = _find_gpon_header_row(rows_iter)
    if header_idx < 0:
        header_idx = 0  # fallback: usar primera fila
    header_row = [str(c or "").strip() for c in rows_iter[header_idx]]
    all_columns = _header_row_to_columns(header_row)
    # Filtrar columnas de indice (_idx_*) - no se envian a la BD
    gpon_drop_columns = {
        "columna_1",
        "columna1",
    }
    real_columns = [
        c for c in all_columns
        if not c.startswith("_idx_") and c not in gpon_drop_columns
    ]
    col_index_map = {c: i for i, c in enumerate(all_columns)}
    data_rows = rows_iter[header_idx + 1:]
    rows = []
    for r in data_rows:
        r = list(r)
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        row = {}
        for col in real_columns:
            i = col_index_map[col]
            val = r[i] if i < len(r) else None
            
            if col in _GPON_DATE_COLUMNS:
                row[col] = parse_date(val)
            elif col in _GPON_INT_COLUMNS:
                row[col] = clean_int(val)
            else:
                row[col] = clean_str(val)

        # Skip summary/total rows from Excel to prevent data pollution
        if str(row.get("ano_entrega")).strip().lower() == "total" or str(row.get("region")).strip().lower() == "total" or str(row.get("estado")).strip().lower() == "total":
            continue

        rows.append(row)
    return rows, real_columns


# ─── Plan POA 2026.xlsx ──────────────────────────────────────────────────────
# Columnas: region, estado, mes, puertos a construir
POA_COLUMNS = ["region", "estado", "mes", "puertos_construir"]
POA_HEADER_NAMES = [
    ("region", ["region", "región"]),
    ("estado", ["estado"]),
    ("mes", ["mes"]),
    ("puertos_construir", ["puertos a construir", "puertos a construir."]),
]


def _find_poa_header_row(rows_iter: list) -> int:
    """
    Busca la fila donde empieza la tabla: la que tiene los 4 encabezados exactos
    (region, estado, mes, puertos a construir) en celdas propias, para no tomar
    una fila con numeros o titulos.
    """
    for idx, row in enumerate(rows_iter):
        if not row:
            continue
        header_candidates = [str(c or "").strip() for c in row]
        if not any(header_candidates):
            continue
        i_region = find_col_exact(header_candidates, ["region", "región"])
        i_estado = find_col_exact(header_candidates, ["estado"])
        i_mes = find_col_exact(header_candidates, ["mes"])
        i_puertos = find_col_exact(header_candidates, ["puertos a construir", "puertos a construir."])
        if i_region < 0 or i_estado < 0 or i_mes < 0 or i_puertos < 0:
            continue
        if len({i_region, i_estado, i_mes, i_puertos}) != 4:
            continue
        return idx
    return -1


def parse_poa_sheet(ws) -> tuple[list[dict], list[str]]:
    """Devuelve (lista de filas, lista de nombres de columnas). Lee TODAS las columnas del Excel."""
    rows_iter = list(ws.iter_rows(min_row=1, max_row=EXCEL_MAX_ROWS, values_only=True))
    if len(rows_iter) < 2:
        return [], []
    header_idx = _find_poa_header_row(rows_iter)
    if header_idx < 0:
        return [], []
    header_row = [str(c or "").strip() for c in rows_iter[header_idx]]
    all_columns = _header_row_to_columns(header_row)
    real_columns = [c for c in all_columns if not c.startswith("_idx_")]
    col_index_map = {c: i for i, c in enumerate(all_columns)}
    data_rows = rows_iter[header_idx + 1:]
    columns = real_columns
    rows = []
    for r in data_rows:
        r = list(r)
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        row = {}
        for col in real_columns:
            i = col_index_map[col]
            val = r[i] if i < len(r) else None
            row[col] = clean_str(val)
        region = row.get("region") or row.get("region_2")
        estado = row.get("estado")
        if region and str(region).upper() == "REGIÓN":
            continue
        if estado and str(estado).upper() == "ESTADO":
            continue
        if not region and not estado and not any(row.get(c) for c in columns if "puertos" in (c or "").lower()):
            continue
        rows.append(row)
    return rows, columns


# ─── Avance OLT.xlsx ─────────────────────────────────────────────────────────
OLT_COLUMNS = [
    "region", "estado", "cc_central", "nombre_central", "cantidad_olt", "proveedor_original", "modelo_original",
    "proveedor_actual", "modelo_actual",
    "modelo_contratacion", "tarjetas", "puertos", "tarjetas_insertadas",
    "fecha_ultima_inserccion", "fecha_instalacion_real_estimada", "fecha_aceptacion_migracion",
    "estatus_olt", "avance", "olt_plan_100_huawei",
]
OLT_HEADER_NAMES = [
    ("region", ["region", "región"]),
    ("estado", ["estado"]),
    ("cc_central", ["cc central"]),
    ("nombre_central", ["nombre de la central", "nombre central"]),
    ("cantidad_olt", ["cantidad olt"]),
    ("proveedor_original", ["proveedor original", "proveedor"]),
    ("modelo_original", ["modelo original", "modelo"]),
    ("proveedor_actual", ["proveedor actual"]),
    ("modelo_actual", ["modelo actual"]),
    ("modelo_contratacion", ["modelo de contratacion", "modelo de contratación"]),
    ("tarjetas", ["tarjetas"]),
    ("puertos", ["puertos"]),
    ("tarjetas_insertadas", ["tarjetas insertadas"]),
    ("fecha_ultima_inserccion", ["fechas ultima inserccion", "fecha ultima inserccion"]),
    ("fecha_instalacion_real_estimada", ["fecha de instalacion real/estimada"]),
    ("fecha_aceptacion_migracion", ["fecha de aceptacion/migracion"]),
    ("estatus_olt", ["estatus olt"]),
    ("avance", ["avance"]),
    ("olt_plan_100_huawei", ["olt plan 100 (huawei)", "olt plan 100 huawei"]),
]


def _find_olt_header_row(rows_iter: list) -> int:
    """Busca la fila de encabezados en Avance OLT (tiene 'region' y 'nombre central' o similar)."""
    for idx, row in enumerate(rows_iter):
        if not row:
            continue
        header_candidates = [str(c or "").strip() for c in row]
        if not any(header_candidates):
            continue
        cols = _header_row_to_columns(header_candidates)
        if "region" in cols and ("nombre_central" in cols or "central" in cols or "nombre_de_la_central" in cols):
            return idx
    return 0


# Nombres snake_case de las columnas de fecha en avance_olt.
# parse_olt_sheet les aplica parse_date() en lugar de clean_str().
_OLT_DATE_COLUMNS = {
    "fechas_ultima_inserccion",
    "fechas_ultima_insercccion",           # variante con typo
    "fecha_ultima_inserccion",
    "fecha_ultima_insercion",
    "fecha_de_instalacion_real_estimada",
    "fecha_instalacion_real_estimada",
    "fecha_de_instalacion_real",
    "fecha_de_aceptacion_migracion",
    "fecha_aceptacion_migracion",
    "fecha_de_aceptacion",
}


def parse_olt_sheet(ws) -> tuple[list[dict], list[str]]:
    """Devuelve (lista de filas, lista de nombres de columnas). Lee TODAS las columnas del Excel.

    - Omite filas ocultas (requiere ws abierto sin read_only=True).
    - Aplica parse_date() a columnas de fecha para que PostgreSQL reciba 'YYYY-MM-DD'
      tanto si la celda es datetime de Excel como si es texto ('ENERO 2026', etc.).
    """
    # Determinar filas ocultas (requiere que ws NO sea read_only)
    hidden_rows: set[int] = set()
    try:
        for row_num, rd in ws.row_dimensions.items():
            if rd.hidden:
                hidden_rows.add(row_num)
    except AttributeError:
        pass  # worksheet en modo read_only: no disponible

    rows_iter = list(ws.iter_rows(min_row=1, max_row=EXCEL_MAX_ROWS, values_only=True))
    if len(rows_iter) < 2:
        return [], []
    header_idx = _find_olt_header_row(rows_iter)
    header_row = [str(c or "").strip() for c in rows_iter[header_idx]]
    all_columns = _header_row_to_columns(header_row)
    # Filtrar columnas de indice (_idx_*) y columnas que ya no queremos en la BD
    olt_drop_columns = {
        "modelo_contratacion",
        "n",
        "parroquia",
        "pais",
        "huawei",
        "otras",
        "municipio",
    }
    real_columns = [
        c for c in all_columns
        if not c.startswith("_idx_") and c not in olt_drop_columns
    ]
    col_index_map = {c: i for i, c in enumerate(all_columns)}
    # Las filas de datos comienzan en la fila Excel header_idx+2 (índice 1-based)
    data_start_excel_row = header_idx + 2
    rows = []
    for offset, r in enumerate(rows_iter[header_idx + 1:]):
        excel_row_num = data_start_excel_row + offset
        if excel_row_num in hidden_rows:
            continue  # saltar fila oculta
        r = list(r)
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        row = {}
        for col in real_columns:
            i = col_index_map[col]
            val = r[i] if i < len(r) else None
            # Columnas de fecha -> parse_date (ISO sin hora); resto -> clean_str
            if col in _OLT_DATE_COLUMNS:
                row[col] = parse_date(val)
            else:
                row[col] = clean_str(val)
        rows.append(row)
    return rows, real_columns


# ─── TXT preview ─────────────────────────────────────────────────────────────
def generate_txt_preview(sheet_name: str, headers: list[str], rows: list[dict]) -> str:
    lines = [
        f"===== Resumen: {sheet_name} =====",
        f"Filas: {len(rows)}, Columnas: {len(headers)}",
        f"Columnas: {', '.join(headers)}",
        "",
        "-- Todas las filas --",
    ]
    widths = [len(h) for h in headers]
    for row in rows:
        for i, h in enumerate(headers):
            val_len = len(str(row.get(h, "") or ""))
            widths[i] = max(widths[i], min(val_len, 40))
    lines.append("  ".join(h.ljust(widths[i]) for i, h in enumerate(headers)))
    for row in rows:
        lines.append("  ".join(
            str(row.get(h, "") or "").ljust(widths[i])
            for i, h in enumerate(headers)
        ))
    lines.append("")
    return "\n".join(lines)


def guardar_datos_enviados_prueba(
    gpon_rows: list[dict],
    gpon_columns: list[str],
    poa_rows: list[dict],
    poa_columns: list[str],
    olt_rows: list[dict],
    olt_columns: list[str],
) -> None:
    """Actualiza los TXT en prueba_txt con los datos enviados (todas las columnas)."""
    os.makedirs(PRUEBA_TXT_DIR, exist_ok=True)
    creados: list[str] = []
    if gpon_rows and gpon_columns:
        path = os.path.join(PRUEBA_TXT_DIR, "datos_enviados_gpon.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write(generate_txt_preview(
                "GPON 2021-2026 (datos enviados a gpon_historico)",
                gpon_columns,
                gpon_rows,
            ))
        creados.append(path)
    if poa_rows and poa_columns:
        path = os.path.join(PRUEBA_TXT_DIR, "datos_enviados_poa.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write(generate_txt_preview(
                "Plan POA 2026 (datos enviados a plan_poa_2026)",
                poa_columns,
                poa_rows,
            ))
        creados.append(path)
    if olt_rows and olt_columns:
        path = os.path.join(PRUEBA_TXT_DIR, "datos_enviados_olt.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write(generate_txt_preview(
                "Avance OLT (datos enviados a avance_olt)",
                olt_columns,
                olt_rows,
            ))
        creados.append(path)
    if creados:
        print(f"  [TXT] Verificacion actualizada en prueba_txt/ ({len(creados)} archivo(s))")


# Índice único por si la tabla ya existía sin la constraint
# plan_poa_2026: siempre TRUNCATE + carga completa (sin upsert)
CREATE_GPON_UNIQUE_INDEX = """
CREATE UNIQUE INDEX IF NOT EXISTS uq_gpon_historico_region_estado_central
ON gpon_historico (region, estado, central);
"""

CREATE_OLT_UNIQUE_INDEX = """
CREATE UNIQUE INDEX IF NOT EXISTS uq_avance_olt_region_estado_nombre_central
ON avance_olt (region, estado, nombre_central);
"""

# Tablas (mínimas; columnas se añaden dinámicamente)
CREATE_GPON_TABLE = """
CREATE TABLE IF NOT EXISTS gpon_historico (
    id         SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""

CREATE_POA_TABLE = """
CREATE TABLE IF NOT EXISTS plan_poa_2026 (
    id         SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""

CREATE_OLT_TABLE = """
CREATE TABLE IF NOT EXISTS avance_olt (
    id         SERIAL PRIMARY KEY,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""

CREATE_USERS_TABLE = """
CREATE TABLE IF NOT EXISTS usuarios (
    id            SERIAL PRIMARY KEY,
    nombre        TEXT NOT NULL,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    rol           TEXT NOT NULL CHECK (rol IN ('administrador', 'empleado', 'gestor de datos')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
"""

# ─── 3. Estructura de Vistas (Roles) ─────────────────────────────────────────
# Roles a nivel de Base de Datos para asegurar la seguridad en lecturas y escrituras
CREATE_ROLES = """
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rol_empleado') THEN
        CREATE ROLE rol_empleado;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rol_administrador') THEN
        CREATE ROLE rol_administrador;
    END IF;
END
$$;
"""

# Permisos para el rol empleado
GRANT_EMPLEADO_PERMISSIONS = """
GRANT USAGE ON SCHEMA public TO rol_empleado;
GRANT SELECT ON gpon_historico TO rol_empleado;
GRANT SELECT ON plan_poa_2026 TO rol_empleado;
GRANT SELECT ON avance_olt TO rol_empleado;
"""

# Permisos para el rol administrador
GRANT_ADMIN_PERMISSIONS = """
GRANT USAGE ON SCHEMA public TO rol_administrador;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rol_administrador;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rol_administrador;
"""

# Tipos por columna para ALTER ADD COLUMN (solo si la tabla ya existe con otro esquema)
GPON_COLUMN_TYPES = [
    ("region", "TEXT"), ("estado", "TEXT"), ("codigo_central", "TEXT"), ("central", "TEXT"),
    ("sub_modalidad", "TEXT"), ("anio_entrega", "INTEGER"), ("puertos_certificados", "INTEGER"),
    ("mes_numero", "INTEGER"), ("odn", "TEXT"), ("fecha_publicacion_ggpm", "DATE"), ("estatus", "TEXT"),
]


def _row_to_tuple(row: dict, columns: list[str], text_columns: set[str] | None = None) -> tuple:
    """Convierte una fila a tupla con valores seguros para Postgres. Si text_columns se pasa, esas columnas se envian como str (nunca int)."""
    out = []
    for c in columns:
        v = safe_for_postgres(row.get(c))
        if text_columns and c in text_columns and v is not None and not isinstance(v, str):
            v = str(v)
        out.append(v)
    return tuple(out)


def _ensure_table_columns(cur, table: str, columns: list[str]):
    """Añade todas las columnas a la tabla (TEXT) si no existen."""
    for col in columns:
        if not col or not re.match(r"^[a-z_][a-z0-9_]*$", col):
            continue
        try:
            cur.execute(f'ALTER TABLE "{table}" ADD COLUMN IF NOT EXISTS "{col}" TEXT;')
        except psycopg2.Error:
            pass


def _dedupe_gpon(rows: list[dict]) -> list[dict]:
    """Sin deduplicacion: cada fila del Excel es un registro independiente (TRUNCATE + INSERT)."""
    return list(rows)


def upsert_gpon(conn, rows: list[dict], columns: list[str]):
    """Carga gpon_historico: TRUNCATE + INSERT con todas las columnas del Excel."""
    if not columns:
        return
    with conn.cursor() as cur:
        cur.execute(CREATE_GPON_TABLE)
        _ensure_table_columns(cur, "gpon_historico", columns)
        cur.execute("TRUNCATE gpon_historico RESTART IDENTITY;")
        if not rows:
            conn.commit()
            return
        cols_quoted = ", ".join(f'"{c}"' for c in columns)
        sql = f'INSERT INTO gpon_historico ({cols_quoted}) VALUES %s'
        template = "(" + ", ".join(["%s"] * len(columns)) + ")"
        values = [_row_to_tuple(r, columns, None) for r in rows]
        execute_values(cur, sql, values, template=template, page_size=500)
    conn.commit()


def upsert_poa(conn, rows: list[dict], columns: list[str]):
    """Plan POA: TRUNCATE + INSERT con todas las columnas del Excel."""
    if not columns:
        return
    with conn.cursor() as cur:
        cur.execute(CREATE_POA_TABLE)
        _ensure_table_columns(cur, "plan_poa_2026", columns)
        cur.execute("TRUNCATE plan_poa_2026 RESTART IDENTITY;")
        if not rows:
            conn.commit()
            return
        cols_quoted = ", ".join(f'"{c}"' for c in columns)
        sql = f'INSERT INTO plan_poa_2026 ({cols_quoted}) VALUES %s'
        template = "(" + ", ".join(["%s"] * len(columns)) + ")"
        values = [_row_to_tuple(r, columns, None) for r in rows]
        execute_values(cur, sql, values, template=template, page_size=500)
    conn.commit()


def _dedupe_olt(rows: list[dict]) -> list[dict]:
    """Sin deduplicacion: cada fila del Excel es un registro independiente (TRUNCATE + INSERT)."""
    return list(rows)


def upsert_olt(conn, rows: list[dict], columns: list[str]):
    """Carga avance_olt: TRUNCATE + INSERT con todas las columnas del Excel."""
    if not columns:
        return
    with conn.cursor() as cur:
        cur.execute(CREATE_OLT_TABLE)
        _ensure_table_columns(cur, "avance_olt", columns)
        cur.execute("TRUNCATE avance_olt RESTART IDENTITY;")
        if not rows:
            conn.commit()
            return
        cols_quoted = ", ".join(f'"{c}"' for c in columns)
        sql = f'INSERT INTO avance_olt ({cols_quoted}) VALUES %s'
        template = "(" + ", ".join(["%s"] * len(columns)) + ")"
        values = [_row_to_tuple(r, columns, None) for r in rows]
        execute_values(cur, sql, values, template=template, page_size=500)
    conn.commit()


def init_users(conn):
    """Crea la tabla usuarios, configura los roles de DB y añade un admin por defecto."""
    with conn.cursor() as cur:
        # 1. Crear tabla de usuarios
        cur.execute(CREATE_USERS_TABLE)

        # 2. Configurar Roles y Permisos en la DB
        # Esto asegura que la DB tenga los perfiles de "empleado" y "administrador"
        print("  [*] Configurando roles y accesos de PostgreSQL...")
        cur.execute(CREATE_ROLES)
        
        # Como las tablas pueden no estar creadas la primera vez, 
        # atrapamos posibles warnings sobre tablas inexistentes (se aplicarán cuando existan)
        try:
            cur.execute(GRANT_EMPLEADO_PERMISSIONS)
            cur.execute(GRANT_ADMIN_PERMISSIONS)
        except Exception as e:
            print(f"      [!] Nota al asignar permisos: {e}")

        # 3. Insertar usuario administrador
        # Usamos tuplas y consultas parametrizadas (%s) para evitar inyección SQL (Seguridad)
        cur.execute("SELECT COUNT(*) FROM usuarios;")
        count = cur.fetchone()[0]
        if count == 0:
            print("  [*] Tabla de usuarios vacía. Creando administrador por defecto...")
            
            # Parametrización segura con psycopg2
            admin_data = ("Administrador Demo", "admin@demo.local", "demo123", "administrador")
            insert_query = """
                INSERT INTO usuarios (nombre, email, password_hash, rol) 
                VALUES (%s, %s, %s, %s)
            """
            cur.execute(insert_query, admin_data)
            conn.commit()
            print("     [OK] Usuario administrador creado (admin@demo.local / demo123)")
        else:
            print(f"  [OK] Tabla usuarios ya contiene {count} registros.")

# ─── Main ──────────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="Procesar Excels GPON, Plan POA 2026 y Avance OLT")
    parser.add_argument("--preview", action="store_true", help="Generar archivos TXT de preview")
    parser.add_argument("--output-dir", default="output", help="Directorio para archivos TXT")
    args = parser.parse_args()

    gpon_rows: list[dict] = []
    gpon_columns: list[str] = []
    poa_rows: list[dict] = []
    poa_columns: list[str] = []
    olt_rows: list[dict] = []
    olt_columns: list[str] = []

    for name, path in EXCEL_FILES.items():
        if not os.path.exists(path):
            print(f"  [!] No encontrado: {path}")
            continue
        print(f"[*] Abriendo: {path}")
        # OLT se abre sin read_only para acceder a row_dimensions (filas ocultas)
        wb = openpyxl.load_workbook(path, read_only=(name != "olt"), data_only=True)
        ws = wb.active
        if not ws:
            wb.close()
            continue
        if name == "gpon":
            gpon_rows, gpon_columns = parse_gpon_sheet(ws)
            print(f"   GPON: {len(gpon_rows)} filas, {len(gpon_columns)} columnas")
        elif name == "poa":
            poa_rows, poa_columns = parse_poa_sheet(ws)
            print(f"   POA: {len(poa_rows)} filas, {len(poa_columns)} columnas")
        elif name == "olt":
            olt_rows, olt_columns = parse_olt_sheet(ws)
            print(f"   OLT: {len(olt_rows)} filas, {len(olt_columns)} columnas")
        wb.close()

    if not (gpon_rows or poa_rows or olt_rows):
        print("[X] No se encontraron datos en ninguno de los archivos.")
        sys.exit(1)

    if args.preview:
        os.makedirs(args.output_dir, exist_ok=True)
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        if gpon_rows and gpon_columns:
            path = os.path.join(args.output_dir, f"preview_gpon_{timestamp}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(generate_txt_preview("GPON 2021-2026", gpon_columns, gpon_rows))
            print(f"  [TXT] Preview GPON: {path}")
        if poa_rows and poa_columns:
            path = os.path.join(args.output_dir, f"preview_poa_{timestamp}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(generate_txt_preview("Plan POA 2026", poa_columns, poa_rows))
            print(f"  [TXT] Preview POA: {path}")
        if olt_rows and olt_columns:
            path = os.path.join(args.output_dir, f"preview_olt_{timestamp}.txt")
            with open(path, "w", encoding="utf-8") as f:
                f.write(generate_txt_preview("Avance OLT", olt_columns, olt_rows))
            print(f"  [TXT] Preview OLT: {path}")

    if DATABASE_URL:
        print(f"\n[*] Conectando a Neon.tech via DATABASE_URL...")
    else:
        print(f"\n[*] Conectando a PostgreSQL ({DB_CONFIG['host']}:{DB_CONFIG['port']}/{DB_CONFIG['dbname']})")
    try:
        conn = psycopg2.connect(DATABASE_URL) if DATABASE_URL else psycopg2.connect(**DB_CONFIG)
        print("  [OK] Conexion exitosa")
        
        # Inicializar y chequear los usuarios
        init_users(conn)

        if gpon_rows and gpon_columns:
            print(f"  [*] Insertando {len(gpon_rows)} filas en gpon_historico ({len(gpon_columns)} columnas)...")
            upsert_gpon(conn, gpon_rows, gpon_columns)
            print("     [OK] Completado")
        if poa_rows and poa_columns:
            print(f"  [*] Insertando {len(poa_rows)} filas en plan_poa_2026 ({len(poa_columns)} columnas)...")
            upsert_poa(conn, poa_rows, poa_columns)
            print("     [OK] Completado")
        if olt_rows and olt_columns:
            print(f"  [*] Insertando {len(olt_rows)} filas en avance_olt ({len(olt_columns)} columnas)...")
            upsert_olt(conn, olt_rows, olt_columns)
            print("     [OK] Completado")
        conn.close()
        print("\n[OK] Proceso finalizado exitosamente")
        guardar_datos_enviados_prueba(gpon_rows, gpon_columns, poa_rows, poa_columns, olt_rows, olt_columns)
    except psycopg2.OperationalError as e:
        print(f"\n[X] Error de conexion a PostgreSQL: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()