# Mecánico Pro (SaaS Multi-Tenant)

Bienvenido al repositorio oficial del **Proyecto de Grado** para el sistema de administración y control de talleres mecánicos "Mecánico Pro".

## Descripción del Proyecto

Mecánico Pro es una plataforma Software-as-a-Service (SaaS) en la nube, construida con arquitectura moderna Serverless y orientada a digitalizar los flujos operativos de talleres mecánicos y franquicias automotrices. 

Ofrece aislamiento de datos absoluto mediante políticas RLS (Row Level Security), control de inventarios precisos con tablas de ventas separadas (Punto de Venta e Insumos Mecánicos), trazabilidad con códigos QR y generación asíncrona de reportes.

### Arquitectura y Tecnologías
- **Frontend:** Next.js (App Router), React, TailwindCSS.
- **Backend (BaaS):** Supabase (PostgreSQL, Storage, Edge Functions, Auth).
- **Contenedores:** Soporte para despliegues ligeros con Docker (Multi-stage build).
- **Procesamiento Móvil:** Compresión de imágenes en el dispositivo del cliente (`browser-image-compression`) para eficiencia en subida de evidencias.

## Estructura de Base de Datos
El proyecto implementa una Tercera Forma Normal (3FN) estricta apoyada en relaciones UUID y Tipos Enumerados de la base de datos para impedir mutaciones indeseadas. 

* **El Núcleo:** La tabla `talleres` gobierna todas las peticiones con la llave `taller_id`.
* **Órdenes e Inventario:** Relación intermedia N a N resuelta mediante la tabla pivote de `repuestos` que congela precios históricos.
* **Sistema de Trazabilidad:** Dualidad de logs de seguridad en la tabla `logs_actividad` (IP de usuarios) y `auditoria_logs` (alteraciones sysadmin).

## Instalación y Desarrollo Local

1. Clona este repositorio.
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. Configura tus variables de entorno en el archivo `.env.local` con tus claves API de Supabase.
4. Levanta el servidor de desarrollo local:
   ```bash
   npm run dev
   ```

El sistema estará escuchando en [http://localhost:3000](http://localhost:3000).

## Autor
**Ricardo Gabriel Montecinos Catacora**
*Desarrollo y Arquitectura de Software*
