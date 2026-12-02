# Catálogo

El catálogo público obtiene los productos directamente desde Google Sheets
mediante el Web App de Apps Script. Next.js consulta ese endpoint en el servidor
en cada solicitud; editar el precio o la publicación en Sheets no requiere un
redeploy.

- [Frontend](./frontend/README.md): configuración, ejecución y validación de
  staging.
- [Apps Script](./apps-script/README.md): publicación de solo lectura y
  retirada explícita del importador heredado.
- [Probar esta rama en un deployment aislado](./README-PRUEBA-DEPLOYMENT.md):
  pasos de preview, comprobaciones de Sheets y rollback sin tocar producción.

La carpeta `backend/` se retiró de esta rama de prueba. No se modifican el
backend alojado, las hojas ni los deployments de producción.

## Rollback

Si la prueba falla, no integres ni publiques esta rama. Si sus cambios ya se
integraron, ejecuta en la rama base `git revert <sha-del-commit-de-la-prueba>`
y despliega la última versión funcional documentada del frontend. Si también
se probó una deployment de staging, restáurala junto con el valor anterior de
`APPS_SCRIPT_CATALOG_URL` de staging. No reviertas ni cambies el backend alojado,
la hoja ni la configuración de producción.
