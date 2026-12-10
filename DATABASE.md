# Diagrama de Base de Datos (Mermaid.js)

Este documento contiene la representación visual de la base de datos de **cantv-project-watch**. El diagrama se genera dinámicamente utilizando [Mermaid.js](https://mermaid.js.org/).

## Modelo Entidad-Relación

```mermaid
erDiagram
    GPON_HISTORICO {
        uuid id PK
        integer n
        string region
        string estado
        string municipio
        string parroquia
        string codigo_central
        string central
        string localidad
        string tipo_nodo
        string modalidad
        string sub_modalidad
        string iniciativa
        integer anio_entrega
        integer puertos_certificados
        string proveedor
        string inicio_construccion
        integer mes_numero
        string mes
        string odn
        string sector
        date fecha_publicacion_ggpm
        string estatus
        timestamp created_at
    }

    PLAN_POA_2026 {
        uuid id PK
        string region
        string estado
        string municipio
        string mes
        integer puertos_construir
        timestamp created_at
    }

    AVANCE_OLT {
        uuid id PK
        string region
        string estado
        string cc_central
        string nombre_central
        integer cantidad_olt
        string proveedor
        string modelo
        string modelo_contratacion
        integer tarjetas
        integer puertos
        integer tarjetas_insertadas
        date fecha_ultima_inserccion
        date fecha_instalacion_real_estimada
        date fecha_aceptacion_migracion
        string estatus_olt
        string avance
        string olt_plan_100_huawei
        timestamp created_at
    }

    USUARIOS {
        serial id PK
        string nombre
        string email
        string password_hash
        string rol
        timestamptz created_at
    }

    %% Relaciones implícitas por geografía y central
    GPON_HISTORICO ||--o{ AVANCE_OLT : "comparte central (codigo_central/cc_central)"
    GPON_HISTORICO ||--o{ PLAN_POA_2026 : "comparte región/estado/municipio"
```

## Notas sobre las tablas

1.  **gpon_historico**: Contiene la data histórica de puertos certificados entre 2021 y 2025.
2.  **plan_poa_2026**: Define las metas de construcción de puertos para el año 2026.
3.  **avance_olt**: Realiza el seguimiento técnico de la instalación y migración de equipos OLT.
4.  **usuarios**: Gestiona el acceso y roles de los usuarios del sistema.

---

> [!TIP]
> Si estás visualizando este archivo en GitHub o VS Code (con extensión de Markdown), el diagrama de arriba se renderizará automáticamente como un gráfico interactivo.
