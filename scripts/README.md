# Scripts de Procesamiento CANTV GPON

## Requisitos

```bash
pip install -r requirements.txt
```

## Configuración

### Neon.tech (recomendado)

Usa la variable `DATABASE_URL` con el connection string de Neon.tech:

```bash
export DATABASE_URL="postgresql://usuario:password@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require"
```

### PostgreSQL local (alternativa)

Si no hay `DATABASE_URL`, usa las variables legacy:

```bash
export PG_HOST=127.0.0.1
export PG_PORT=5432
export PG_DATABASE=db_gpon
export PG_USER=postgres
export PG_PASSWORD=
```

## Estructura de archivos

```
scripts/
├── actualizar_db.py          # Script principal
├── requirements.txt          # Dependencias Python
├── README.md                 # Esta documentación
└── archivos_excel/           # Carpeta con los archivos Excel
    ├── GPON 2021-2026.xlsx
    ├── Plan POA 2026.xlsx
    └── Avance OLT.xlsx
```

## Uso

### Enviar datos a PostgreSQL
```bash
python actualizar_db.py
```

### Generar preview TXT + enviar a PostgreSQL
```bash
python actualizar_db.py --preview
```

### Cambiar directorio de salida para TXT
```bash
python actualizar_db.py --preview --output-dir ./previews
```

## Columnas procesadas

### GPON 2021-2026.xlsx
- region, estado, codigo de la central, central, Sub-modalidad
- año entrega, puertos certificados, mes #, odn
- fecha de publicacion de ggpm informa, estatus

### Plan POA 2026.xlsx
- region, estado, mes, puertos a construir

### Avance OLT.xlsx
- region, estado, cc central, nombre de la central, cantidad olt
- proveedor, modelo, modelo de contratacion, tarjetas, puertos
- tarjetas insertadas, fechas ultima inserccion
- fecha de instalacion real/estimada, fecha de aceptacion/migracion
- estatus olt, avance, olt plan 100 (huawei)

## Tablas y lógica de carga

- **gpon_historico**: UPSERT por (region, estado, central) — evita duplicados, actualiza si ya existe.
- **avance_olt**: UPSERT por (region, estado, nombre_central) — evita duplicados, actualiza si ya existe.
- **plan_poa_2026**: TRUNCATE y carga completa (se borra la tabla y se vuelve a cargar).

Los valores nulos o celdas vacías del Excel se guardan como NULL en Postgres. Las tablas se crean automáticamente si no existen.
