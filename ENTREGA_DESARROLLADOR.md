# Tablero Mi Gusto · entrega para dominio independiente

Esta entrega contiene el código fuente completo y actualizado del tablero, junto con los datos históricos recuperados de la versión anterior.

## Actualización del 15 de diciembre de 2026

Se corrigieron los siguientes errores:

### Carga de unidades

- El lector ya no toma el primer subtotal que encuentra en el reporte de Data Live.
- Busca la fila que contiene el total general de los siete días.
- Acepta encabezados de fecha mixtos del reporte.
- Muestra un mensaje claro cuando el archivo no posee siete fechas visibles.
- Permite volver a seleccionar el mismo archivo después de un intento.

La corrección se verificó con reportes reales de Data Live de 7.620 y 14.821 unidades.

### Carga de gastos

- Prioriza la columna `Tipo Gasto` sobre `Grupo de Gasto`.
- Conserva la descripción original del reporte.
- Filtra los movimientos según la semana seleccionada.
- Convierte correctamente los importes del formato utilizado por Data Live.
- Separa sueldos y comisiones para trasladarlos a Gestión de Delivery.
- Informa cuando el archivo no contiene movimientos del período seleccionado.
- Permite volver a seleccionar el mismo archivo.

La corrección se verificó con el reporte histórico de gastos: se reconocieron 20 movimientos correspondientes a la semana del 1 al 7 de octubre.

## Datos históricos incluidos

La carpeta `data/` contiene:

- archivos JSON separados por tienda y mes;
- `seed-current-data.sql`, con 121 registros históricos del tablero y 84 precios;
- `generate-seed.mjs`, para regenerar el SQL desde los JSON;
- información de Villa Crespo, Vicente López y Cañitas recuperada el 4 de diciembre de 2026.

## Instalación recomendada

Requisitos: Node.js 22+, pnpm 11, Cloudflare Workers y una base Cloudflare D1.

```bash
corepack enable
pnpm install
pnpm build
npx wrangler login
npx wrangler d1 create mi-gusto-propios
```

Luego se debe configurar el `database_id` devuelto por Cloudflare en `dist/server/wrangler.json`, manteniendo el binding con el nombre `DB`.

Crear las tablas e importar la información histórica:

```bash
npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0000_charming_king_cobra.sql
npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0001_yellow_frightful_four.sql
npx wrangler d1 execute mi-gusto-propios --remote --file=data/seed-current-data.sql
```

Publicar:

```bash
npx wrangler deploy --config dist/server/wrangler.json
```

## Archivos principales

- `app/page.tsx`: interfaz, cálculos y lectura de Excel/PDF.
- `app/api/dashboard/route.ts`: guardado y consulta del tablero.
- `app/api/prices/route.ts`: matriz compartida de precios.
- `drizzle/`: estructura de base de datos.
- `data/`: datos históricos e importación.
- `public/`: identidad visual.

## Importante

El proyecto no es un HTML estático. Necesita servidor y base de datos para mantener las cargas semanales, leer Excel/PDF, calcular indicadores y conservar la información histórica.
