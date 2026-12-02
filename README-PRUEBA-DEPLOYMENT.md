# Probar esta rama en un deployment aislado

Esta guía valida la rama `agents/remove-backend-and-validate-frontend` en un
preview/staging del frontend. Usa una copia de prueba de Google Sheets y una
implementación de prueba de Apps Script. No conectes el preview a producción,
no promociones el deployment y no modifiques ni apagues el backend alojado.

## 1. Crear el entorno de prueba

1. En el proveedor del frontend, crea un preview deployment asociado a esta rama
   (o a un commit de esta rama). Configura el directorio raíz del proyecto como
   `frontend/`, instala dependencias con `npm ci`, usa `npm run build` como
   comando de build y `npm run start` para iniciar. Usa Node.js 20.9 o superior.
2. Crea una copia de prueba de la hoja. No uses la hoja de producción.
3. Abre esa copia y crea o vincula un proyecto de Apps Script de prueba. Copia
   el contenido de `apps-script/Catalog.gs`. No copies `Import.gs` ni
   `import-notification.gs` de versiones antiguas.
4. En Apps Script, publica el proyecto de prueba como **Aplicación web**:
   ejecútala como el propietario de la copia y permite acceso anónimo si las
   políticas de Workspace lo autorizan. Usa la URL `/exec` de esta
   implementación de prueba.
5. Si el proyecto de prueba ya tenía código anterior, elimina allí el
   importador viejo, revisa **Desencadenadores** y desactiva los triggers que
   lo invoquen. Quita `IMPORT_API_URL`, `IMPORT_API_BASE_URL` y
   `IMPORT_API_TOKEN` de las propiedades del proyecto de prueba solo si ese
   código ya no las necesita. No hagas limpieza en el proyecto de producción.

## 2. Configurar el preview

En las variables **solo del entorno Preview/Staging** del proveedor, configura:

```text
APPS_SCRIPT_CATALOG_URL=https://script.google.com/macros/s/ID_DE_PRUEBA/exec
```

Usa la URL real del Web App de prueba. No configures `NEXT_PUBLIC_` ni
variables de backend. No sobrescribas las variables Production. Guarda la
configuración y vuelve a desplegar el preview para que el servidor Next.js la
reciba. Conserva el enlace del preview y el identificador de despliegue.

Si el proveedor no permite separar variables de Preview y Production, detente:
no continúes con un cambio que pueda alterar el entorno de producción.

## 3. Preparar datos de prueba

La primera fila de la hoja debe contener:

```text
codigo | nombre | categoria | precio | stock | vigente | imagen_url
```

Añade una fila con un código único de prueba, un precio fácil de reconocer,
stock mayor que cero, `vigente` marcado y `imagen_url` con una imagen HTTPS
pública que no requiera autenticación. No incluyas información de clientes ni
datos reales del negocio.

## 4. Comprobar el catálogo

1. Abre el preview y recarga. Confirma que el producto aparece con el precio,
   stock y la imagen esperados.
2. En las herramientas de desarrollador del navegador, revisa **Network**:
   debe aparecer una solicitud a `/api/catalog` y una respuesta con
   `products`. No debe haber una solicitud del navegador al backend. La ruta
   del servidor consulta la URL configurada de Apps Script.
3. Cambia el precio en la hoja de prueba y recarga el preview sin desplegar.
   Confirma que aparece el nuevo precio.
4. Desmarca `vigente` y recarga sin desplegar. Confirma que el producto ya no
   aparece. Vuelve a marcarlo si quieres conservar la fila de prueba.
5. Comprueba que la imagen carga desde la URL HTTPS; el frontend no carga
   archivos por un proxy del backend.
6. Revisa la configuración efectiva del preview: solo debe apuntar al Web App
   de prueba de Apps Script. La comprobación de independencia no requiere apagar
   el backend alojado; no configures una URL de backend para este preview.

Si algo falla, revisa la respuesta de `/api/catalog` y los logs del preview. Un
404 del Web App indica que el catálogo no está publicado; una URL vacía o
incorrecta debe corregirse en la configuración **de prueba** y requiere
actualizar el preview.

## 5. Registrar resultado

No anotes tokens, credenciales ni datos de clientes. Guarda los resultados en
el registro de la tarea o PR, no en este archivo:

| Dato/comprobación | Resultado |
| --- | --- |
| Rama y commit probados | Pendiente |
| URL/ID del preview | Pendiente |
| Hoja de prueba y Web App `/exec` de prueba | Pendiente |
| Producto e imagen visibles | Pendiente |
| Precio actualizado al recargar sin redeploy | Pendiente |
| Producto oculto al desmarcar `vigente` | Pendiente |
| Sin llamadas del navegador al backend | Pendiente |
| Triggers/importador heredado revisados en Apps Script de prueba | Pendiente |

## 6. Rollback

- Si las comprobaciones fallan, no promociones ni integres esta rama. Desactiva
  o elimina el preview siguiendo el procedimiento del proveedor.
- Si llegaste a desplegar un preview funcional anterior, restáuralo y recupera
  su valor previo de `APPS_SCRIPT_CATALOG_URL` **de staging**.
- Si los cambios se integraron, revierte el commit de esta prueba con
  `git revert <sha-del-commit-de-la-prueba>`.
- Mantén intactos la hoja, el proyecto Apps Script, las variables y los
  deployments de producción, además del backend alojado.

La rama elimina el backend del repositorio, no el servicio alojado. Esta prueba
no autoriza borrar, editar, pausar ni cambiar su configuración.
