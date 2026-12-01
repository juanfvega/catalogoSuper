export function getCatalogApiUrl(path) {
  const configuredUrl = process.env.CATALOG_API_BASE_URL;

  if (!configuredUrl) {
    throw new Error("CATALOG_API_BASE_URL no está configurada.");
  }

  let baseUrl;
  try {
    baseUrl = new URL(configuredUrl);
  } catch {
    throw new Error("CATALOG_API_BASE_URL debe ser una URL válida.");
  }

  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("CATALOG_API_BASE_URL debe usar HTTP o HTTPS.");
  }

  return new URL(path, `${baseUrl.href.replace(/\/+$/, "")}/`);
}
