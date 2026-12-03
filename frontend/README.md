# Catálogo web

Frontend público construido con Next.js. El servidor de Next.js consulta el
catálogo publicado mediante el Web App de Apps Script; el navegador solo
solicita la ruta local `/api/catalog`. El catálogo no depende del backend del
repositorio para mostrar productos o imágenes.

## Requisitos y ejecución local

- Node.js 20.9 o superior.
- El Web App de Apps Script desplegado como aplicación web y accesible desde el
  servidor Next.js.

Desde este directorio:

```bash
npm install
cp .env.example .env.local
```

Define `APPS_SCRIPT_CATALOG_URL` en `.env.local` con la URL `/exec` del Web App
de prueba, luego inicia el frontend:

```bash
npm run dev
```

Visita <http://localhost:3000>. Las pruebas se ejecutan con `npm test`; el build
de producción se comprueba con `npm run build`.

## Publicación y datos

Despliega este directorio como una aplicación Next.js en Vercel, Render u otro
proveedor que ejecute el servidor Next.js. Configura `APPS_SCRIPT_CATALOG_URL`
como variable de entorno **del servidor** con la URL completa del Web App. No
uses el prefijo `NEXT_PUBLIC_`: la ruta se consume exclusivamente en el servidor.

El servidor consulta Apps Script en cada solicitud y usa `cache: "no-store"`;
el navegador solicita `/api/catalog` al mismo origen. Una recarga obtiene los
valores publicados actuales de Sheets sin redeploy del frontend ni del script.
Un `404` significa que el catálogo aún no está publicado. Los errores HTTP,
respuestas JSON inválidas y fallos de conexión se devuelven como errores
identificables, no como una lista vacía.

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

## Validación de staging

Realiza la comprobación en una copia de la hoja y deployments de staging. La
rama solo contiene cambios del repositorio: no cambia proyectos alojados,
deployments, variables ni datos de producción.

1. Registra las identificaciones de frontend y Web App de Apps Script de
   staging, la hoja de prueba, fecha y responsable; no registres credenciales.
2. Publica en la hoja una fila de prueba con código único, precio conocido,
   `vigente` marcado y `imagen_url` con una imagen HTTPS pública. Recarga el
   sitio y confirma producto, precio e imagen.
3. Cambia el precio en Sheets y recarga sin desplegar; confirma el precio nuevo.
4. Desmarca `vigente` y recarga sin desplegar; confirma que el producto no se
   muestra.
5. Verifica que `APPS_SCRIPT_CATALOG_URL` apunta al endpoint de Apps Script de
   staging y que el código no consulta el backend.

| Comprobación | Resultado/evidencia |
| --- | --- |
| Entorno, frontend, Apps Script y responsable | No ejecutado: no se proporcionó entorno de staging |
| Producto e imagen visibles desde Sheets | Pendiente de validación manual en staging |
| Precio actualizado sin redeploy | Pendiente de validación manual en staging |
| Producto despublicado sin redeploy | Pendiente de validación manual en staging |
| Apps Script | 4 pruebas pasaron |
| Frontend | 8 pruebas pasaron con Node.js 20.20.2 |
| Build sin directorio backend | Pasó con Next.js 16.4.6 |

## Rollback

No mezcles la rama de prueba si la validación falla. Si el cambio ya se integró,
revierte su commit con un commit de reversión. Si se desplegó una versión de
staging, vuelve a la última versión funcional documentada de frontend y restaura
la URL de Apps Script de staging registrada antes de la prueba. La retirada del
código del repositorio no modifica el backend alojado; no cambies el backend,
las variables de producción ni la hoja de producción para revertir.

## Datos temporales del menú

Las descripciones de promociones y horarios/dirección usan texto de ejemplo.
El enlace de Instagram también es temporal (`https://example.com/instagram`).
Reemplaza esos valores en `app/page.js` antes de publicar para el negocio real.
