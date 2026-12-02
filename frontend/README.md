# Catálogo web

Frontend público construido con Next.js. El servidor de Next.js consulta el
catálogo publicado mediante el Web App de Apps Script; el navegador solo solicita
la ruta local `/api/catalog`.

## Requisitos

- Node.js 20.9 o superior.
- El Web App de Apps Script desplegado como aplicación web y accesible desde el
  servidor Next.js.

## Ejecutar localmente

Desde este directorio:

```bash
npm install
cp .env.example .env.local
```

Edita `.env.local` y define `APPS_SCRIPT_CATALOG_URL` con la URL completa del Web
App de Apps Script (terminada en `/exec`). Luego inicia el frontend:

```bash
npm run dev
```

Visita <http://localhost:3000>. Las pruebas de la ruta se ejecutan con
`npm test`. Para producción:

```bash
npm run build
npm run start
```

## Publicar

Despliega este directorio como una aplicación Next.js en Vercel, Render u otro
proveedor que ejecute el servidor Next.js. Configura `APPS_SCRIPT_CATALOG_URL`
como variable de entorno **del servidor** con la URL completa del Web App (por
ejemplo, `https://script.google.com/macros/s/DEPLOYMENT_ID/exec`). No uses el
prefijo `NEXT_PUBLIC_`: la ruta se consume exclusivamente en el servidor y la
URL no se incluye en el JavaScript del navegador.

El navegador solicita `/api/catalog` al mismo origen; el servidor Next.js
consulta Apps Script y devuelve el catálogo con el formato `{ "products": [] }`.
Un `404` significa que el catálogo aún no está publicado. Los errores HTTP,
respuestas JSON inválidas y fallos de conexión se devuelven como errores
identificables, no como una lista vacía. La aplicación no requiere FastAPI ni
Neon para servir el catálogo.

El catálogo usa `imagen_url` como referencia pública. Las URLs HTTPS absolutas
se cargan directamente desde su origen en el navegador; si el valor está vacío
o la imagen no carga, la card muestra un marcador sin afectar el resto del
catálogo. Otras referencias, incluidos nombres de archivo, también muestran el
marcador. El frontend no utiliza un proxy de imágenes ni depende de FastAPI o
Neon.

## Datos temporales del menú

Las descripciones de promociones y horarios/dirección usan texto de ejemplo.
El enlace de Instagram también es temporal (`https://example.com/instagram`).
Reemplaza esos valores en `app/page.js` antes de publicar para el negocio real.
