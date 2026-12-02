# Importar Google Sheets con Apps Script

Este Apps Script envía manualmente la tabla completa de la hoja activa a
`POST /imports`. El servicio valida el snapshot y responde `202` cuando lo
recibe; ese acuse no confirma que el catálogo ya esté publicado.

## Preparar el proyecto

1. Crea un proyecto de Apps Script vinculado a la hoja o copia `Import.gs` en
   un proyecto existente.
2. La primera fila debe contener los encabezados exactos `codigo`, `nombre`,
   `categoria`, `precio`, `stock` y `vigente`. `imagen_url` es opcional; puede
   contener una URL HTTPS válida o un nombre de archivo terminado en `.jpg`,
   `.jpeg`, `.png` o `.webp`. Los nombres admiten mayúsculas y minúsculas,
   empiezan con una letra o número y solo usan caracteres alfanuméricos, punto,
   guion o guion bajo; las columnas adicionales se ignoran.
3. Mantén los códigos como texto en Sheets para preservar guiones y ceros
   iniciales. `precio` debe ser numérico y `stock` un entero. `vigente` puede
   ser una casilla de verificación o el texto `SI`/`NO` (se ignoran espacios
   alrededor y mayúsculas/minúsculas). Una casilla marcada se envía como
   `true`; una desmarcada, como `false`.
4. En **Configuración del proyecto → Propiedades del script**, agrega:
   - `IMPORT_API_URL`: URL completa HTTPS del endpoint, terminada en `/imports`
     (por ejemplo, `https://api.example.com/imports`).
   - `IMPORT_API_TOKEN`: el mismo valor configurado como `IMPORT_API_TOKEN` en
     el servidor.
5. Guarda y recarga la hoja. Revisa **Compartir** en Google Drive y limita los
   permisos de edición de la hoja y del proyecto de Apps Script al dueño y a
   personas autorizadas. Los editores del proyecto pueden cambiar el código y
   acceder a propiedades usadas por el script; Script Properties no sustituyen
   la restricción de editores.

No escribas el token en celdas, archivos del repositorio, registros ni código
fuente. El endpoint debe ser accesible desde Apps Script por HTTPS.

## Publicar una lectura anónima del catálogo

El mismo proyecto ofrece `doGet` como Web App de solo lectura. Lee la pestaña
activa del spreadsheet vinculado y responde `{"products":[...]}` con únicamente
las filas cuyo `vigente` sea `true` o `SI`. Cada producto incluye solo los
campos públicos `codigo`, `nombre`, `categoria`, `precio`, `stock`, `imagen_url` y
`vigente`; las columnas adicionales se ignoran. El valor de `imagen_url` se
devuelve tal como está en la hoja (URL HTTPS o nombre de archivo).

Para desplegarlo:

1. En Apps Script, selecciona **Implementar → Nueva implementación** y elige
   **Aplicación web**.
2. Configura **Ejecutar como** con tu cuenta (el propietario de la hoja) y
   **Quién tiene acceso** como **Cualquier usuario** / **Anyone**, para permitir
   consultas sin iniciar sesión. La disponibilidad de acceso anónimo puede
   depender de las políticas de Google Workspace.
3. Implementa y comparte la URL terminada en `/exec` como endpoint público de
   lectura.
4. No compartas la hoja ni concedas acceso de edición a quienes solo consultan
   el endpoint. Limita los editores del proyecto de Apps Script al propietario
   y a personas autorizadas; quienes pueden editar el script pueden cambiar lo
   que expone.

La implementación solo define `doGet` para el Web App y usa `getValues()` para
leer la hoja; no define una ruta HTTP de escritura ni modifica celdas. La URL
pública permite consultar el catálogo, no operar la hoja.

## Ejecutar una importación

Después de terminar la edición y comprobar que el bloque de productos está
completo, selecciona **Importar catálogo → Enviar snapshot completo** en la
hoja. No se crea un disparador automático: cada ejecución es una decisión
manual del operador.

El script lee todos los valores de la hoja activa, ignora filas vacías al final
y detiene el envío si hay filas vacías entre productos para que los números de
fila de los errores coincidan con Sheets. Antes de enviar el snapshot, valida
cada fila: `vigente` debe ser una casilla o `SI`/`NO`, e `imagen_url` debe estar
vacía, ser una URL HTTPS válida o un nombre de archivo permitido. Ante un valor
inválido, se indica el número de fila y no se envía el snapshot. Los valores se
envían bajo `productos` con los nombres del contrato. `vigente` se envía como
booleano JSON; `imagen_url` vacío se envía como `null`, y una referencia informada
se conserva sin descargar ni subir el archivo.

Un HTTP `202` con `operation_id` y estado `received` se muestra como acuse de
recepción. Errores HTTP, configuración incompleta, encabezados inválidos y
respuestas inesperadas se reportan como errores de ejecución; el cuerpo de
error de validación del backend se incluye en el mensaje.

## Verificación manual

Prueba primero contra un entorno de staging:

1. Importa una fila de prueba válida con un `codigo` único y confirma el toast
   con `operation_id` y estado recibido.
2. Prueba una fila inválida (por ejemplo, `stock` negativo) y confirma que la
   ejecución muestra el error HTTP `422` con el detalle del backend.
3. Revisa los registros de ejecución y confirma que no contienen el token.

No uses una fila inválida en producción para esta prueba.

## Comprobación en staging de la plantilla

Usa una copia de staging de la hoja con las tres filas válidas de ejemplo y
códigos únicos que no se hayan usado antes en ese entorno. Ejecuta **Importar
catálogo → Enviar snapshot completo** y confirma lo siguiente:

1. La importación termina sin error y muestra el identificador de operación.
2. Consulta `GET /imports/{operation_id}` en el endpoint de staging con el
   mismo bearer token. El resultado debe tener estado `published` y un
   `version_id`; el toast `received` por sí solo no confirma la publicación.
3. Consulta el catálogo publicado y confirma que contiene los tres productos,
   con `vigente` booleano y las referencias `imagen_url` esperadas (`null`, URL o
   nombre de archivo). La importación solo envía el snapshot a `/imports`; no
   llama a la ruta de carga de archivos.

No pegues tokens en la hoja ni en comandos que queden guardados en el historial.
Para ejecutar las pruebas locales del validador del Apps Script, usa
`node apps-script/tests/Import.test.js` desde la raíz del repositorio;
las pruebas del backend se ejecutan desde `backend/` con
`uv run python -m unittest`.
