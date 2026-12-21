<div align="center">

# Mi Gusto · Tiendas Propias

**Tablero de gestión operativa y financiera para supervisores de Tiendas Propias**

![Next.js](https://img.shields.io/badge/Next.js-16.3-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

</div>

---

## Descripción

Aplicación web diseñada para centralizar el seguimiento semanal de las tiendas propias de **Mi Gusto** (**Villa Crespo**, **Vicente López** y **Cañitas**). Permite importar reportes reales de **Data Live** (Excel y PDF), procesar unidades vendidas y gastos operativos, separar costos de delivery, cargar inventario de personal, administrar la matriz de precios y conservar el historial en **Supabase**.

> La aplicación se sirve bajo el base path `/operaciones/tiendaspropias` y compila como exportación estática (`out/`) lista para servidor propio (DonWeb / Apache / Nginx).

---

## Funcionalidades principales

- **Carga semanal de unidades:** lectura de reportes Excel/PDF de Data Live con detección de totales generales de 7 días y encabezados mixtos.
- **Carga y clasificación de gastos:** importación filtrada por semana, priorización por `Tipo Gasto`, conversión de importes y separación automática de sueldos/comisiones para **Gestión de Delivery**.
- **Inventario de personal:** importación multi-hoja desde Excel con detección flexible de columnas (`Nombre`, `Apellido`, `Puesto`, `Estado`).
- **Mantenimiento y Auditorías en PDF:** carga, extracción automática de hallazgos con `pdfjs-dist` y apertura segura en navegador mediante `Blob` URLs.
- **Matriz compartida de precios:** administración de precios base y presentaciones por producto (`product_prices`).
- **Visualización e indicadores:** gráficos interactivos con Recharts y métricas consolidadas por tienda, mes y semana.

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| **Framework & UI** | Next.js 16 (App Router, Static Export), React 19, TypeScript, Tailwind CSS v4 |
| **Componentes & Gráficos** | Radix UI / Base UI, Lucide React, Recharts |
| **Procesamiento de archivos** | SheetJS (`xlsx`), `pdfjs-dist` |
| **Base de datos** | Supabase (`@supabase/supabase-js`) |
| **Validación** | React Hook Form, Zod |

---

## Requisitos previos

- **Node.js** `>= 22.13.0`
- **pnpm** `11.x` (`corepack enable`)

---

## Instalación y ejecución local

### 1. Instalar dependencias

```bash
pnpm install
```

### 2. Configurar variables de entorno

Copiá `.env.example` a `.env.local` y completá las credenciales de tu proyecto de Supabase:

```bash
cp .env.example .env.local
```

Variables requeridas:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 3. Levantar en desarrollo

```bash
pnpm run dev
```

Abre `http://localhost:3000/operaciones/tiendaspropias/` con recarga instantánea (Turbopack).

---

## Build y despliegue en servidor propio (DonWeb)

Genera el bundle estático optimizado en la carpeta `out/`:

```bash
pnpm run build
```

Luego subí el contenido de `out/` al directorio `/operaciones/tiendaspropias/` de tu servidor web (DonWeb / Apache / Nginx).

---

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `pnpm run dev` | Inicia el servidor de desarrollo Next.js (puerto `3000`) |
| `pnpm run build` | Genera la exportación estática de producción en `out/` |
| `pnpm start` | Inicia el servidor Next.js (si corrés en modo Node) |
| `pnpm run lint` | Ejecuta ESLint sobre el proyecto |

---

## Estructura del proyecto

```text
├── app/                # Páginas, layouts y estilos (Next.js App Router)
├── components/ui/      # Componentes UI base (shadcn / Radix / Base UI)
├── data/               # Respaldos JSON históricos por tienda y mes
├── hooks/              # Hooks reutilizables
├── lib/                # Cliente de Supabase y utilidades
├── public/             # Assets estáticos e identidad visual
├── .env.example        # Plantilla de variables de entorno
└── next.config.ts      # Configuración de Next.js (static export + basePath)
```
