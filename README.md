# Dashboard de Monitoreo GPON y OLT — Versión Demo

Aplicación web de portafolio para visualización y análisis de infraestructura de red GPON, seguimiento de metas POA y monitoreo técnico de equipos OLT.

> **Versión Demostrativa:** Esta copia funciona **100% con datos sintéticos en memoria** (`api/mockData.js`) sin conexión a bases de datos corporativas ni exposición de información real.

## Características Principales

- **Panel Ejecutivo (Inicio):** KPIs consolidados, progreso POA vs. puertos certificados y tendencia anual (2022–2026).
- **GPON Actual e Histórico:** Análisis mensual, semanal, por región/estado, modalidad y mapa interactivo de Venezuela.
- **Plan / Construido (POA):** Cruce de metas planificadas frente a puertos certificados con porcentajes de cumplimiento.
- **Monitoreo OLT:** Resumen general, equipos en construcción/migración y cambio de tecnología.
- **Carga de Excel en Memoria y Vistas Compartidas:** Simulación interactiva de carga `.xlsx`, gestión de usuarios demo y enlaces compartidos de solo lectura.

## Tecnologías Utilizadas

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts, react-simple-maps, TanStack Query.
- **Backend / API:** Express / Vite Middleware / Vercel Serverless Functions con soporte automático de **Modo Demo** (`DEMO_MODE=true` o ausencia de `DATABASE_URL`).

## Ejecución Local

Asegúrate de tener instalado [Node.js](https://nodejs.org/) (v18 o superior).

1. **Instalar dependencias:**
   ```sh
   npm install
   ```

2. **Iniciar servidor de desarrollo (Modo Demo automático):**
   ```sh
   npm run dev
   ```
   En consola verás: `[DEMO MODE] Usando datos ficticios en memoria (sin BD)`.

3. **Construir y ejecutar en modo standalone (opcional):**
   ```sh
   npm run build
   npm run server
   ```

## Credenciales Demo de Prueba

| Rol | Correo | Contraseña | Permisos |
| --- | --- | --- | --- |
| Administrador (`admin`) | `admin@demo.local` | `demo123` | Acceso completo (incluye Carga de Datos y Empleados) |
| Administrador (`admin`) | `gerente@demo.local` | `demo123` | Acceso completo |
| Analista (`viewer`) | `analista@demo.local` | `demo123` | Visualización de paneles y reportes |

## Estructura del Proyecto

- `api/mockData.js`: Generador determinístico de datos sintéticos y estado en memoria para el modo demo.
- `api/index.js`, `server.js`, `vite-plugin-backend.js`: Puntos de entrada del backend con detección automática de modo demo.
- `src/pages`: Vistas del dashboard (`Index`, `GponActual`, `HistoricoGpon`, `PlanConstruido`, `OltResumen`, `OltConstruccion`, `OltCambioTecnologia`, `DataUpload`, `Empleados`, `SharedView`).
- `src/components`: Componentes reutilizables, mapa de Venezuela y navegación.
- `public`: Activos estáticos y GeoJSON (`venezuela-states.json`).
