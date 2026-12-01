# Catálogo web

Frontend público construido con Next.js. Lee los productos publicados desde
`GET /catalog`; no accede a Google Sheets ni necesita el token de importación.

## Requisitos

- Node.js 20.9 o superior.
- La API del catálogo disponible en una URL accesible desde el servidor Next.js.

## Ejecutar localmente

Desde este directorio:

```bash
npm install
cp .env.example .env.local
```

Edita `.env.local` y define `CATALOG_API_BASE_URL` con la URL base de la API.
Por ejemplo, `http://localhost:8000`. Luego inicia el frontend:

```bash
npm run dev
```

Visita <http://localhost:3000>. Para producción:

```bash
npm run build
npm run start
```

## Publicar

Despliega este directorio como una aplicación Next.js en Vercel, Render u otro
proveedor que ejecute el servidor Next.js. Configura `CATALOG_API_BASE_URL` como
variable de entorno **del servidor** en el entorno de despliegue (por ejemplo,
`https://api.example.com`) y vuelve a desplegar. No uses el prefijo
`NEXT_PUBLIC_`: la URL se consume en las rutas proxy del servidor y no se
incluye en el JavaScript del navegador. La app no requiere un token para leer
el catálogo.

El navegador solicita `/api/catalog` al mismo origen; el servidor Next.js hace
la solicitud a `GET /catalog`. Las referencias de imagen `/images/CODIGO`
también se sirven mediante un proxy de Next.js. Esto evita requerir CORS en la
API. Si el proveedor aplica reglas de red saliente, permite desde el servidor
Next.js conexiones HTTPS a la API configurada.

Las imágenes HTTPS absolutas se cargan directamente. Las referencias de imagen
que no sean una URL HTTPS ni una ruta pública `/images/CODIGO` se presentan con
un marcador porque el contrato no proporciona una ruta pública para resolver
nombres de archivo sueltos.

## Datos temporales del menú

Las descripciones de promociones y horarios/dirección usan texto de ejemplo.
El enlace de Instagram también es temporal (`https://example.com/instagram`).
Reemplaza esos valores en `app/page.js` antes de publicar para el negocio real.
