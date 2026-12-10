# Arquitectura del Proyecto

## 🏢 Contexto del Proyecto

Este proyecto está desarrollado específicamente para la **Gerencia de la Oficina de Proyectos de CANTV**.

El objetivo principal de esta aplicación es servir como una herramienta interna moderna, eficiente y escalable que permita a la gerencia monitorear, gestionar y organizar la información relacionada con los proyectos, empleados y operaciones críticas bajo su responsabilidad. Al digitalizar y centralizar estos procesos, se busca optimizar la toma de decisiones y mejorar el flujo de trabajo dentro de la institución.

---

## 🏗️ Visión General de la Arquitectura

El sistema sigue una arquitectura moderna basada en el patrón **Cliente-Servidor**. Está dividido principalmente en dos grandes bloques tecnológicos que se comunican entre sí a través de una API RESTful.

### 1. Frontend (Cliente)
Es la interfaz gráfica con la que interactúan los usuarios (empleados/gerentes de CANTV). Está diseñado para ser rápido, reactivo y fácil de usar, ejecutándose íntegramente en el navegador web.

### 2. Backend & Base de Datos (Servidor)
Es el motor del sistema detrás de escena. Se encarga de procesar las reglas de negocio, validar la información y leer/escribir los datos de forma segura en la base de datos centralizada.

---

## 🛠️ Stack Tecnológico (Construido con)

A continuación, se detallan las tecnologías específicas elegidas para cada capa del proyecto y el *porqué* de su elección:

### 💻 Frontend (Interfaz de Usuario)

* **React (v18):** Librería principal para construir la interfaz de usuario basada en componentes reutilizables. Permite crear interfaces dinámicas y reactivas.
* **TypeScript:** Empleado como lenguaje principal (un superconjunto de JavaScript). Añade tipado estático, lo que reduce drásticamente los errores en tiempo de ejecución y mejora la experiencia y seguridad durante el desarrollo.
* **Vite:** Herramienta de construcción (build tool) y servidor de desarrollo. Se eligió por su extrema rapidez al compilar y servir la aplicación en comparación con herramientas antiguas como Webpack.
* **Tailwind CSS:** Framework de CSS basado en clases utilitarias. Permite diseñar y estilizar la aplicación rápidamente y mantener un diseño consistente sin tener que escribir CSS tradicional.
* **Shadcn UI & Radix UI:** Colección de componentes de interfaz accesibles y altamente personalizables (botones, modales, menús, etc.). No es una librería que se instala de golpe, sino código que se integra al proyecto, dándonos control total sobre el diseño.
* **React Router DOM:** Encargado del enrutamiento. Permite la navegación entre las diferentes páginas de la aplicación (Login, Dashboard, Empleados, etc.) sin recargar la página web (Single Page Application).
* **TanStack Query (React Query):** Herramienta esencial para la gestión del estado del servidor. Se usa para hacer las peticiones a la base de datos/API, manejar el estado de "cargando", cachear respuestas y sincronizar los datos en tiempo real de forma eficiente.
* **React Hook Form + Zod:** Utilizados en conjunto para la creación de formularios y validación de datos. Evitan que información incorrecta o incompleta sea enviada al servidor.

### ⚙️ Backend & Base de Datos

* **Node.js & Express:** Entorno de ejecución y framework de servidor ligero. Express se encarga de exponer los "Endpoints" (rutas de la API) que el Frontend consume para hacer operaciones CRUD (Crear, Leer, Actualizar, Borrar) sobre los datos.
* **PostgreSQL (`pg`):** Sistema de gestión de bases de datos relacional. Elegido por su robustez, integridad referencial y capacidad para manejar grandes volúmenes de datos transaccionales, ideal para un entorno corporativo como CANTV.
* **Neon Tech / Supabase:** Infraestructura de base de datos en la nube para alojar y gestionar de forma escalable la instancia de PostgreSQL.

---

## 🔄 Flujo de Datos Típico

Para entender cómo funcionan juntas estas piezas, veamos un flujo estándar en la aplicación (ej. Crear un nuevo empleado):

1. **Interacción:** El usuario completa un formulario en la pantalla de la aplicación (*React, Tailwind components*).
2. **Validación Frontend:** Antes de enviar, el formulario valida que los datos tengan el formato correcto (*React Hook Form, Zod*).
3. **Petición (Request):** React Query hace una petición HTTP `POST` a la ruta designada en el servidor (Ej. `/api/empleados`).
4. **Procesamiento Backend:** El servidor de Node.js (*Express*) recibe la petición, valida los permisos y prepara la consulta SQL.
5. **Base de Datos:** El servidor ejecuta la consulta SQL segura utilizando el driver `pg` para insertar el nuevo empleado en *PostgreSQL*.
6. **Respuesta (Response):** La base de datos confirma el guardado, Express devuelve un código de éxito al Frontend.
7. **Actualización UI:** React Query detecta el éxito, invalida la caché de la lista de empleados para obtener los datos más recientes automáticamente, y la interfaz de usuario (*React*) se actualiza mostrando el nuevo registro, usualmente acompañado de una notificación de éxito (*sonner toast*).
