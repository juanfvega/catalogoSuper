# Backend del catálogo

API HTTP construida con FastAPI.

## Preparar el entorno

Desde este directorio (`backend/`), instala las dependencias con:

```bash
uv sync
```

## Iniciar el servidor

Ejecuta la aplicación con Uvicorn:

```bash
uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

La API queda disponible en `http://localhost:8000`. El comando `uv run backend`
no inicia el servidor ASGI; actualmente ejecuta una función que solo imprime un
mensaje.

## Health check

La ruta `GET /` responde con HTTP `200` y:

```json
{"status": "ok"}
```

La respuesta indica que el servicio está disponible y no incluye valores de
configuración.

## Persistencia del catálogo

El backend guarda los catálogos en SQLite. Por defecto, la base de datos se crea
en `backend/data/catalog.db`. Para usar un volumen persistente en otro
directorio, define `CATALOG_DATABASE_PATH` con la ruta del archivo antes de
iniciar el servicio:

```bash
CATALOG_DATABASE_PATH=/var/lib/catalogo/catalog.db uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

`POST /catalog/versions` recibe la lista completa de productos, crea una nueva
versión incremental y la publica en una transacción. Las versiones anteriores
se conservan como instantáneas completas. Cada producto requiere `codigo`
(SKU de 3–20 caracteres A-Z, 0-9 o `-`), `nombre` (3–100 caracteres),
`categoria` (3–50 caracteres), `precio` mayor que cero, `stock` entero no
negativo y `vigente` booleano. `imagen_url` es opcional; si se informa, debe ser un
nombre de archivo permitido (sin distinguir mayúsculas/minúsculas) o una URL
HTTPS válida. Una imagen vacía se almacena como omitida; no se asigna un recurso
predeterminado hasta que se defina.

Ejemplo:

```bash
curl -X POST http://localhost:8000/catalog/versions \
  -H 'Content-Type: application/json' \
  -d '{
    "products": [{
      "codigo": "PROD-001",
      "nombre": "Alfajor de Dulce de Leche x6",
      "categoria": "Panadería y Pastelería",
      "precio": 6500.00,
      "stock": 24,
      "imagen_url": "prod-001.jpg",
      "vigente": true
    }]
  }'
```

La respuesta HTTP `201` contiene el identificador incremental, la fecha de
creación y la instantánea publicada. Los cuerpos inválidos (incluidos SKU
duplicados dentro de la misma versión) responden con HTTP `422`.

## Lectura pública del catálogo

`GET /catalog` no requiere autenticación y devuelve la versión actualmente
publicada con todos sus productos y los campos del contrato (`codigo`, `nombre`,
`categoria`, `precio`, `stock`, `imagen_url` y `vigente`). El valor de `imagen_url` se
devuelve tal como fue almacenado: puede ser un nombre de archivo o una URL
HTTPS. Si todavía no hay una versión publicada, la ruta responde HTTP `404`.
FastAPI publica el contrato de respuesta en OpenAPI.

Ejemplo:

```bash
curl http://localhost:8000/catalog
```

Respuesta:

```json
{
  "version_id": 1,
  "created_at": "2026-11-27T18:29:00.000Z",
  "products": [
    {
      "codigo": "PROD-001",
      "nombre": "Alfajor de Dulce de Leche x6",
      "categoria": "Panadería y Pastelería",
      "precio": "6500.0",
      "stock": 24,
      "imagen_url": "prod-001.jpg",
      "vigente": true
    }
  ]
}
```

## Imágenes de productos

La integración puede guardar una imagen con `POST /products/{codigo}/image`,
usando `multipart/form-data` con el campo `image` y el mismo bearer token
configurado en `IMPORT_API_TOKEN`. Se aceptan JPEG, PNG y WebP de hasta 10 MiB.
El nombre enviado por el cliente no se utiliza como ruta. La respuesta incluye
una referencia estable como `/images/PROD-001`; `GET /images/{codigo}` sirve
esa imagen públicamente, sin autenticación. La publicación del catálogo no
consulta las imágenes cargadas ni reemplaza `imagen_url`; la hoja conserva la
referencia que proporciona. Para usar explícitamente una imagen cargada, define
`imagen_url` como `/images/<CODIGO>` en los datos del producto.

Por defecto, los archivos se guardan en `backend/data/product-images`. Para
usar un volumen persistente, define `PRODUCT_IMAGE_STORAGE_PATH` con el
directorio correspondiente:

```bash
PRODUCT_IMAGE_STORAGE_PATH=/var/lib/catalogo/product-images uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

Ejemplo de carga:

```bash
curl -X POST http://localhost:8000/products/PROD-001/image \
  -H 'Authorization: Bearer <IMPORT_API_TOKEN>' \
  -F 'image=@producto.png'
```

## Importación de snapshots

`POST /imports` recibe un snapshot completo en `productos` y requiere un token
Bearer configurado mediante `IMPORT_API_TOKEN`. Los productos se validan contra
el mismo contrato antes de aceptar la operación. Si hay errores, responde con
HTTP `422` y un `detail.errors` con `row`, `field` y `message`; los números de
fila corresponden a Google Sheets, suponiendo encabezados en la fila 1 y el
primer producto en la fila 2. Los códigos duplicados se informan en todas las
filas involucradas. Un snapshot inválido no recibe un identificador de
operación ni inicia publicación.

Un snapshot válido responde HTTP `202` con un `operation_id` y estado
`received`. Este acuse confirma la recepción; no significa que el catálogo ya
esté publicado.

El estado final puede consultarse con
`GET /imports/{operation_id}`, usando el mismo bearer token. Las respuestas
pueden tener estado `received`, `published`, `rejected` o `failed`. Una
operación publicada incluye `version_id`; los estados rechazados o fallidos
incluyen errores accionables en `errors`. Un identificador desconocido responde
HTTP `404`.

Ejemplo de llamada:

```bash
curl -X POST http://localhost:8000/imports \
  -H 'Authorization: Bearer <IMPORT_API_TOKEN>' \
  -H 'Content-Type: application/json' \
  -d '{
    "productos": [{
      "codigo": "PROD-001",
      "nombre": "Alfajor de Dulce de Leche x6",
      "categoria": "Panadería y Pastelería",
      "precio": 6500.00,
      "stock": 24,
      "imagen_url": "prod-001.jpg",
      "vigente": true
    }]
  }'
```

Configura `IMPORT_API_TOKEN` en el entorno del servidor. No lo incluyas en la
hoja ni en el código fuente.

### Consultar el resultado final

El `202 received` inicial confirma únicamente la recepción del snapshot. La API
lo publica y conserva un resultado consultable mediante
`GET /imports/{operation_id}`, usando el mismo bearer token:

```bash
curl http://localhost:8000/imports/<operation_id> \
  -H 'Authorization: Bearer <IMPORT_API_TOKEN>'
```

El estado será `received`, `published` o `failed`. La respuesta incluye
`version_id` cuando se publicó; en caso de fallo incluye un `message` accionable.
Las solicitudes rechazadas antes de aceptar la operación responden HTTP `422`
con los errores por fila y no tienen un `operation_id`.

### Notificaciones desde Apps Script

El archivo [`../apps-script/import-notification.gs`](../apps-script/import-notification.gs)
se puede copiar al proyecto Apps Script que envía los snapshots. Define estas
propiedades en **Configuración del proyecto > Propiedades del script**:

| Propiedad | Valor |
| --- | --- |
| `IMPORT_API_BASE_URL` | URL base del backend, por ejemplo `https://api.example.com` |
| `IMPORT_API_TOKEN` | El mismo bearer token configurado en el backend |
| `RESPONSABLE_EMAIL` | Dirección de correo que recibirá los resultados |

La función `importCatalogSnapshot(productos)` envía el snapshot, consulta el
resultado por `operation_id` hasta recibir un estado final y usa
`MailApp.sendEmail()` para notificar publicación, rechazo o fallo. Si vence el
tiempo de espera, notifica que el resultado sigue pendiente y no lo presenta
como una publicación exitosa. Autoriza los permisos de Apps Script para
solicitudes externas y envío de correo al ejecutar la función por primera vez.

## Entorno de ejecución

`APP_ENV` puede usarse para identificar el entorno de ejecución, por ejemplo
`development`, `staging` o `production`. Actualmente la aplicación no lee esta
variable ni cambia su configuración según su valor; definirla por sí sola no
altera el comportamiento del servicio. No se debe incluir su valor ni otros
detalles de configuración en la respuesta del health check.

## Desplegar en Vercel

Vercel ejecuta FastAPI como una Function y asigna una URL HTTPS estable al
proyecto. El directorio raíz del proyecto Vercel debe ser `backend/`; su
`pyproject.toml` define `src.backend.main:app` como entrypoint y
`.python-version` selecciona Python 3.12. La función es sin estado: no uses
SQLite ni el directorio local de imágenes como almacenamiento de producción.

### Crear y conectar almacenamiento

1. Crea una base PostgreSQL en Neon y copia su connection string de producción
   (preferiblemente la URL pooled).
2. Solo si vas a cargar archivos con `POST /products/{codigo}/image`, crea un
   Vercel Blob store **público** y conéctalo al proyecto. El SDK de Python usa
   la conexión OIDC de Vercel; también admite `BLOB_READ_WRITE_TOKEN`. Si las
   imágenes del catálogo usan URLs HTTPS externas, puedes omitir Blob.
3. En **Vercel → Project → Settings → Environment Variables**, agrega los
   secretos para Production:

   | Variable | Contenido |
   | --- | --- |
   | `DATABASE_URL` | Connection string de Neon |
   | `IMPORT_API_TOKEN` | Token bearer aleatorio y exclusivo para importar |
   | `CORS_ALLOWED_ORIGINS` | Orígenes web exactos separados por coma |
   | `BLOB_READ_WRITE_TOKEN` | Opcional: carga de imágenes sin conexión OIDC |

   No guardes estos valores en el repositorio, archivos `.env` versionados,
   logs ni solicitudes de soporte. Configura el mismo `IMPORT_API_TOKEN` en
   **Propiedades del script** de Apps Script. No definas
   `CATALOG_DATABASE_PATH` ni `PRODUCT_IMAGE_STORAGE_PATH` en producción.

### Publicar y actualizar

1. Importa el repositorio en Vercel y configura **Root Directory** como
   `backend/`. Conecta Neon y Blob al entorno Production.
2. Define `CORS_ALLOWED_ORIGINS` con el origen HTTPS exacto de la web, por
   ejemplo `https://catalogo.example.com` (sin `/` final). No uses `*` ni
   comodines `*.vercel.app`; las previews no quedan autorizadas salvo que se
   agreguen explícitamente.
3. Despliega desde la rama de producción conectada o desde `backend/` con
   Vercel CLI (`vercel deploy --prod`). Vercel muestra el dominio permanente
   del proyecto; usa esa URL como base de `IMPORT_API_URL` en Apps Script y
   como `CATALOG_API_BASE_URL` en el frontend.
4. Después de cambiar variables de entorno, vuelve a desplegar para que la
   Function las reciba. Los siguientes despliegues de la rama de producción
   actualizan la API y mantienen el mismo dominio.

### Comprobación y recuperación

- Comprueba `GET https://<dominio-del-proyecto>/` y espera HTTP `200` con
  `{"status":"ok"}`. La respuesta no revela configuración.
- Comprueba `GET /catalog` desde la web autorizada y desde otro origen:
  únicamente el primero debe incluir `Access-Control-Allow-Origin`.
- Comprueba que `/imports` devuelve `401` sin token o con uno incorrecto y
  `202` con el token correcto y un snapshot válido. No uses el token en la URL.
- Publica el catálogo; si conectaste Blob, carga también una imagen de prueba.
  Luego despliega una nueva versión y confirma que el catálogo sigue disponible
  y, si usas Blob, que la imagen también persiste. Las URLs HTTPS externas se
  guardan como referencias en Neon; el backend no descarga esos archivos.
- Si una actualización rompe la API, vuelve a una deployment anterior desde
  **Vercel → Deployments**. No borres ni recrees la base o el Blob store al
  revertir código.
- Habilita y revisa los respaldos/PITR de Neon según el plan de la cuenta.
  Para exportar manualmente la base, usa:

  ```bash
  pg_dump --format=custom --file=backup.dump "$DATABASE_URL"
  ```

  Restaura únicamente en la base destino prevista mediante el flujo de restore
  de Neon o `pg_restore`; verifica el destino antes de reemplazar datos.
- El respaldo de PostgreSQL no incluye imágenes. Mantén un respaldo separado
  del contenido del Blob store y sus rutas `products/<CODIGO>`; restaura los
  objetos en el mismo store público para conservar `/images/<CODIGO>`.

El origen web autorizado no está definido todavía. Hasta configurarlo como
`CORS_ALLOWED_ORIGINS`, el backend no habilita lectura cross-origin; el proxy
del frontend documentado en [`../frontend/README.md`](../frontend/README.md)
continúa funcionando sin CORS porque consulta la API desde el servidor Next.js.
