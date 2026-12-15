# Tablero Mi Gusto · instalación en dominio independiente

## Qué contiene este paquete

Este ZIP incluye el código fuente completo del tablero y una copia de los datos guardados entre septiembre y diciembre de 2026 para Villa Crespo, Vicente López y Cañitas, además de la matriz de precios.

El tablero **no es un único HTML estático**. Necesita servidor y base de datos porque guarda cargas semanales, procesa Excel y PDF, calcula indicadores y conserva información histórica. Subir solamente un `index.html` a un hosting básico dejaría esas funciones sin operar.

## Tecnología

- React 19 + Vinext/Vite.
- Cloudflare Worker como servidor.
- Cloudflare D1 (SQLite) como base de datos.
- Node.js 22 o superior.
- pnpm 11.

La opción más directa para conservar el funcionamiento actual es desplegarlo en **Cloudflare Workers** y conectar allí el dominio propio.

## 1. Preparar el proyecto

```bash
corepack enable
pnpm install
pnpm build
```

## 2. Crear la base de datos

Iniciar sesión en Cloudflare y crear D1:

```bash
npx wrangler login
npx wrangler d1 create mi-gusto-propios
```

Cloudflare devolverá un `database_id`. Después del build, abrir `dist/server/wrangler.json` y reemplazar el identificador de base de datos de la vinculación `DB` por el `database_id` real. Mantener `binding: "DB"`.

## 3. Crear tablas y migrar la información actual

```bash
npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0000_charming_king_cobra.sql
npx wrangler d1 execute mi-gusto-propios --remote --file=drizzle/0001_yellow_frightful_four.sql
npx wrangler d1 execute mi-gusto-propios --remote --file=data/seed-current-data.sql
```

El archivo `data/seed-current-data.sql` ya está generado con la información recuperada del tablero vigente al momento de esta exportación. Los JSON originales quedan en `data/` como respaldo.

## 4. Publicar

```bash
npx wrangler deploy --config dist/server/wrangler.json
```

## 5. Conectar el dominio

En Cloudflare:

1. Ir a **Workers & Pages**.
2. Abrir el Worker publicado.
3. Entrar a **Settings → Domains & Routes**.
4. Elegir **Add → Custom Domain**.
5. Cargar el dominio o subdominio, por ejemplo `tablero.migusto.com.ar`.

El dominio debe estar administrado en la misma cuenta de Cloudflare o delegarse mediante sus DNS.

## Acceso de usuarios

La lista de accesos que hoy administra ChatGPT Sites no se traslada automáticamente. En el dominio independiente el desarrollador deberá definir una de estas opciones:

- acceso público;
- contraseña única;
- usuarios individuales para Lidia, supervisores y futuros colaboradores;
- autenticación corporativa.

No conviene publicar el dominio sin resolver este punto porque el tablero contiene información operativa de las tiendas.

## Archivos principales

- `app/page.tsx`: interfaz y lógica del tablero.
- `app/api/dashboard/route.ts`: lectura y guardado de cargas.
- `app/api/prices/route.ts`: matriz compartida de precios.
- `drizzle/`: estructura de la base de datos.
- `public/`: logo e imágenes.
- `data/`: respaldo y migración de información actual.

## Importante

- Antes de ponerlo en producción, probar carga, guardado y lectura de Excel/PDF.
- Verificar que el Worker tenga la vinculación D1 con el nombre exacto `DB`.
- Configurar autenticación antes de compartir el dominio.
- Guardar una copia privada del ZIP: contiene información operativa de las tiendas.
