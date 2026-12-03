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

El catálogo usa `imagen_url` como referencia de imagen. Las URLs HTTPS absolutas
se cargan directamente desde su origen en el navegador. También se aceptan
nombres de archivo `.jpg`, `.jpeg`, `.png` o `.webp`, que se buscan en
`frontend/public/images/`. Por ejemplo, guarda
`frontend/public/images/7791620187761.webp` e ingresa
`7791620187761.webp` en `imagen_url` de la fila correspondiente en Sheets. Usa
imágenes propias o con licencia de uso. Agregar o cambiar archivos de imagen
requiere volver a desplegar el frontend.

Solo se aceptan nombres de archivo, no rutas ni subdirectorios. Si la referencia
no es válida, el archivo no existe o la imagen no carga, la card muestra el
marcador actual sin afectar el resto del catálogo. El frontend no utiliza un
proxy de imágenes ni depende de FastAPI o Neon.

## Validación de staging antes de retirar el backend actual

Ejecuta esta comprobación con una copia de staging de la hoja y una deployment
de staging del frontend. No cambies la hoja, el endpoint ni la configuración de
producción. La imagen de prueba debe ser una URL HTTPS pública que pueda abrirse
sin autenticación, o una imagen local añadida al directorio
`frontend/public/images/` antes de desplegar staging.

1. Anota el entorno, la deployment del frontend, la deployment `/exec` de Apps
   Script, la fecha y el responsable. En la hoja, publica un producto de prueba
   con un `codigo` único, precio conocido, `vigente` marcado y `imagen_url` con
   la URL de imagen de prueba.
2. Abre el sitio de staging y recarga. Confirma que el producto aparece con el
   nombre, precio, stock e imagen esperados. Si la imagen no carga, comprueba la
   URL desde una ventana privada y revisa que permita acceso público.
3. Cambia el precio en la hoja y recarga el sitio sin desplegar. Confirma que se
   ve el nuevo precio.
4. Desmarca `vigente` en la fila de prueba y recarga sin desplegar. Confirma que
   el producto ya no aparece. Vuelve a publicarlo si aún se necesita para la
   prueba del fallo.
5. En la configuración **solo de staging** del frontend, apunta
   `APPS_SCRIPT_CATALOG_URL` a un host reservado no resoluble como
   `https://catalog-endpoint-unavailable.invalid/exec` y aplica el mecanismo de
   actualización de configuración del proveedor. No uses una URL que responda
   `404`: la ruta interpreta ese estado como catálogo aún no publicado. Recarga
   el sitio: debe mostrar “No pudimos cargar el catálogo” y el error “La API no
   está disponible en este momento.”. Restaura inmediatamente la URL correcta
   de staging y confirma que el catálogo vuelve a cargar. No provoques el fallo
   en producción.

### Registrar el resultado

No marques esta verificación como completada hasta ejecutar los pasos y guardar
el resultado con la deployment/configuración usada. No incluyas tokens,
credenciales ni datos de clientes.

| Comprobación | Resultado/evidencia |
| --- | --- |
| Entorno, frontend, Apps Script, fecha y responsable | Pendiente |
| Producto e imagen visibles con los datos de Sheets | Pendiente |
| Precio actualizado al recargar, sin redeploy | Pendiente |
| Producto despublicado y ausente al recargar, sin redeploy | Pendiente |
| Error visible durante fallo simulado y recuperación al restaurar la URL | Pendiente |

### Rollback

Antes de retirar el backend actual, registra el identificador de la última
deployment funcional del sitio y el origen/configuración de catálogo que usaba
el flujo anterior (sin copiar secretos). El repositorio no identifica ese
destino anterior, por lo que estos datos deben completarse con el operador del
entorno; no adivines una URL ni retires el backend para ejecutar la prueba.

| Dato requerido para rollback | Valor |
| --- | --- |
| Deployment funcional anterior del frontend | Pendiente |
| Origen/configuración anterior del catálogo (sin secretos) | Pendiente |

Si la validación falla, conserva el backend y la hoja. Restaura la última
deployment funcional del frontend y la configuración/origen documentados para
el flujo anterior desde el proveedor de despliegue. Luego comprueba que el sitio
puede cargar el catálogo y su imagen, registra el resultado del rollback y deja
el cambio de Apps Script pendiente de corrección. Retira el backend solo después
de que todas las comprobaciones estén aprobadas y el procedimiento de rollback
haya sido verificado.

## Datos temporales del menú

Las descripciones de promociones y horarios/dirección usan texto de ejemplo.
El enlace de Instagram también es temporal (`https://example.com/instagram`).
Reemplaza esos valores en `app/page.js` antes de publicar para el negocio real.
