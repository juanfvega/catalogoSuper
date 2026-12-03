# Catálogo público desde Google Sheets

Este Apps Script publica una lectura anónima del catálogo de la pestaña activa
mediante `doGet`. Sheets es la fuente editable: cambiar el precio, `vigente` o
los demás campos no requiere desplegar una nueva versión del script. Al volver
a cargar el sitio, Next.js solicita el catálogo a Apps Script sin caché local.

## Preparar el proyecto

1. Crea un proyecto de Apps Script vinculado a una copia de prueba de la hoja o
   copia `Catalog.gs` en el proyecto de staging.
2. La primera fila debe contener los encabezados exactos `codigo`, `nombre`,
   `categoria`, `precio`, `stock` y `vigente`. `imagen_url` es opcional; puede
   contener una URL HTTPS o una referencia como nombre de archivo. Las columnas
   adicionales se ignoran.
3. Mantén los códigos como texto para preservar guiones y ceros iniciales.
   `precio` debe ser numérico y `stock` un entero. `vigente` puede ser una
   casilla de verificación o el texto `SI`/`NO` (se ignoran espacios y
   mayúsculas/minúsculas).
4. En Apps Script, selecciona **Implementar → Nueva implementación** y elige
   **Aplicación web**. Configura **Ejecutar como** con el propietario de la hoja
   y **Quién tiene acceso** como **Cualquier usuario** / **Anyone**, sujeto a las
   políticas de Google Workspace.
5. Usa la URL `/exec` de esa implementación como `APPS_SCRIPT_CATALOG_URL` del
   servidor Next.js. No uses `NEXT_PUBLIC_`: la ruta local `/api/catalog`
   consulta Apps Script desde el servidor.

El endpoint devuelve `{"products":[...]}` con únicamente las filas publicadas
(`vigente` verdadero o `SI`) y los campos públicos `codigo`, `nombre`,
`categoria`, `precio`, `stock`, `imagen_url` y `vigente`. No modifica la hoja,
no necesita tokens y no ofrece rutas de escritura. Las URLs HTTPS de imágenes
se cargan desde su origen público; nombres de archivo y valores vacíos se
representan con el marcador del frontend.

Limita los editores de la hoja y del proyecto de Apps Script a personas
autorizadas. Quien pueda editar el proyecto puede cambiar el contenido que
expone la URL pública.

## Retirada del importador heredado

El menú **Importar catálogo → Enviar snapshot completo** y el código que usaba
`POST /imports` y consultaba el estado de importación se retiraron del
repositorio. El catálogo se actualiza editando Sheets; no hay una importación de
snapshots ni un disparador automático definido en estos archivos.

Eliminar archivos de este repositorio no cambia proyectos de Apps Script ya
copiados o desplegados. Al probar en staging, elimina del proyecto de staging
las copias anteriores del importador y de `import-notification.gs`, comprueba
en **Desencadenadores** que no haya triggers instalados que llamen al
importador, y quita las propiedades `IMPORT_API_URL`,
`IMPORT_API_BASE_URL` e `IMPORT_API_TOKEN` si ya no las usa otro código de ese
proyecto. No hagas esos cambios en el proyecto de producción como parte de esta
prueba.

## Validación de staging y resultado

Usa una copia de la hoja y deployments de staging. No edites la hoja de
producción ni cambies deployments o variables de producción.

1. Registra el identificador de la hoja de prueba, el frontend y el Web App
   `/exec` de staging (sin tokens), la fecha y el responsable.
2. Añade en Sheets un producto con código único, precio conocido, `vigente`
   marcado y una imagen HTTPS pública. Recarga el frontend y confirma sus datos
   e imagen.
3. Cambia el precio y recarga sin desplegar. Confirma el nuevo valor.
4. Desmarca `vigente` y recarga sin desplegar. Confirma que el producto ya no
   aparece.
5. Confirma en la configuración de staging que el frontend apunta al Web App
   de Apps Script y que no existe configuración ni llamada al backend. No
   provoques fallos ni hagas cambios en producción.

| Comprobación | Resultado/evidencia |
| --- | --- |
| Datos de entorno de staging y responsable | No ejecutado: este worktree no incluye una hoja ni deployments de staging |
| Producto e imagen publicados desde Sheets | Pendiente de validación manual en staging |
| Precio actualizado al recargar, sin redeploy | Pendiente de validación manual en staging |
| Producto despublicado al recargar, sin redeploy | Pendiente de validación manual en staging |
| Tests Apps Script | 4 pruebas pasaron con `node apps-script/tests/Catalog.test.js` |
| Tests frontend | 8 pruebas pasaron con Node.js 20.20.2 |
| Build frontend sin directorio backend | `npm run build` pasó con Next.js 16.4.6 |

Las pruebas locales del endpoint se ejecutan desde la raíz con
`node apps-script/tests/Catalog.test.js`; las de frontend y el build se ejecutan
desde `frontend/` con `npm test` y `npm run build`.

## Rollback

La prueba no elimina ni modifica el backend alojado, la hoja de producción ni
sus deployments. No mezcles la rama de prueba. Si se necesita revertir un cambio
ya integrado, crea un commit de reversión del commit de esta prueba; no reescribas
la historia compartida. Si se desplegó staging, vuelve a desplegar la última
versión funcional de staging y restaura allí la URL de Apps Script que estaba
registrada antes de la prueba. Mantén intactos los valores y deployments de
producción.
