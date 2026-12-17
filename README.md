<div align="center">

# Mi Gusto · Tiendas Propias

**Tablero de gestión operativa y financiera para supervisores de Tiendas Propias**

![Next.js](https://img.shields.io/badge/Next-%23000.svg?style=for-the-badge&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-%23F38020.svg?style=for-the-badge&logo=Cloudflare&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle-%23000000.svg?style=for-the-badge&logo=drizzle&logoColor=C5F74F)
![Tailwind CSS](https://img.shields.io/badge/tailwindcss-%2338B2AC.svg?style=for-the-badge&logo=tailwind-css&logoColor=white)

</div>

---

## Descripción

Aplicación web full-stack diseñada para centralizar el seguimiento semanal de las tiendas propias de **Mi Gusto** (**Villa Crespo**, **Vicente López** y **Cañitas**). Permite importar reportes reales de **Data Live** (Excel y PDF), procesar unidades vendidas y gastos operativos, separar costos de delivery, administrar la matriz de precios y conservar el historial de indicadores en **Cloudflare D1**.

> La aplicación se sirve bajo el base path `/operaciones/tiendaspropias`.

---

## Funcionalidades principales

- **Carga semanal de unidades:** lectura de reportes Excel/PDF de Data Live con detección de totales generales de 7 días y encabezados mixtos.
- **Carga y clasificación de gastos:** importación filtrada por semana, priorización por `Tipo Gasto`, conversión de importes y separación automática de sueldos/comisiones para **Gestión de Delivery**.
- **Matriz compartida de precios:** administración de precios base y presentaciones por producto (`product_prices`).
- **Visualización e indicadores:** gráficos interactivos con Recharts y métricas consolidadas por tienda, mes y semana.
- **Persistencia histórica:** almacenamiento en SQLite distribuido (**Cloudflare D1**) con esquema tipado mediante **Drizzle ORM** y datos iniciales recuperados en `data/`.

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| **Framework & UI** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| **Componentes & Gráficos** | Radix UI / Base UI, Lucide React, Recharts |
| **Procesamiento de archivos** | SheetJS (`xlsx`), `pdfjs-dist` |
| **Runtime & Build** | Vinext, Vite 8, Cloudflare Workers, Wrangler 4 |
| **Base de datos** | Cloudflare D1, Drizzle ORM & Drizzle Kit |
| **Validación** | React Hook Form, Zod |

---

## Requisitos previos

- **Node.js** `>= 22.13.0`
- **pnpm** `11.x` (`corepack enable`)
- Cuenta de **Cloudflare** (solo necesaria para desplegar en producción con Wrangler y D1 remoto)

---

## Instalación y ejecución local

### 1. Instalar dependencias

```bash
pnpm install
```

### 2. Levantar el proyecto

#### Opción A — Runtime completo (Workers + D1 local, recomendado)

Compila la aplicación con Vinext y la ejecuta localmente con Wrangler en `http://127.0.0.1:8787/operaciones/tiendaspropias/`:

```bash
pnpm run build
pnpm start
```

> El estado local de D1 se persiste automáticamente en `.wrangler/state`.

#### Opción B — Desarrollo de UI con HMR rápido

Si estás iterando solo sobre interfaz y estilos con recarga instantánea (`http://localhost:3000/operaciones/tiendaspropias/`):

```bash
pnpm run dev:next
```

> **Nota:** `pnpm run dev` (`vinext dev`) también está disponible en el puerto `5173`, aunque en Windows puede presentar desconexiones intermitentes (`ECONNRESET`) en el socket local de Miniflare. En ese caso, usá `pnpm run build` + `pnpm start` o `pnpm run dev:next`.

---

## Base de datos y datos históricos

El esquema está definido en [`db/schema.ts`](db/schema.ts) (`dashboard_records` y `product_prices`) y las migraciones SQL se encuentran en [`drizzle/`](drizzle/).

### Cargar migraciones y seed en D1 local

```bash
npx wrangler d1 execute mi-gusto-propios --local --persist-to .wrangler/state --file=drizzle/0000_charming_king_cobra.sql
npx wrangler d1 execute mi-gusto-propios --local --persist-to .wrangler/state --file=drizzle/0001_yellow_frightful_four.sql
npx wrangler d1 execute mi-gusto-propios --local --persist-to .wrangler/state --file=data/seed-current-data.sql
```

Si actualizás los JSON históricos en `data/`, podés regenerar `data/seed-current-data.sql` con:

```bash
node data/generate-seed.mjs
```

---

## Despliegue en producción (Cloudflare)

1. Autenticarse y crear la base D1 en Cloudflare:
   ```bash
   npx wrangler login
   npx wrangler d1 create mi-gusto-propios
   ```
2. Configurar el `database_id` devuelto en `dist/server/wrangler.json` manteniendo el binding `DB`.
3. Aplicar migraciones y datos iniciales en remoto:
   ```bash
   npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0000_charming_king_cobra.sql
   npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0001_yellow_frightful_four.sql
   npx wrangler d1 execute mi-gusto-propios --remote --file=data/seed-current-data.sql
   ```
4. Publicar el Worker:
   ```bash
   pnpm run build
   npx wrangler deploy --config dist/server/wrangler.json
   ```

---

## Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `pnpm run build` | Compila la app con Vinext/Vite para Cloudflare Workers |
| `pnpm start` | Inicia el servidor local con Wrangler + D1 persistente |
| `pnpm run dev` | Inicia el servidor de desarrollo `vinext dev` (puerto `5173`) |
| `pnpm run dev:next` | Inicia `next dev` con Turbopack (puerto `3000`) |
| `pnpm run lint` | Ejecuta ESLint sobre el proyecto |
| `pnpm run db:generate` | Genera nuevas migraciones SQL con Drizzle Kit |

---

## Estructura del proyecto

```text
├── app/                # Páginas, layouts y estilos (Next.js App Router)
├── build/              # Plugin de Vite para entorno local
├── data/               # JSON históricos por tienda/mes y script de seed SQL
├── db/                 # Conexión a D1 y esquema de Drizzle ORM
├── drizzle/            # Migraciones SQL generadas
├── public/             # Assets estáticos e identidad visual
├── scripts/            # Utilidades de ejecución y entorno
├── next.config.ts      # Configuración de Next.js y basePath
├── drizzle.config.ts   # Configuración de Drizzle Kit
└── vite.config.ts      # Configuración de Vite, Vinext y Cloudflare plugin
```
