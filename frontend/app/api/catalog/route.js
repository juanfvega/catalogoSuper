export const dynamic = "force-dynamic";

function jsonResponse(body, status) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const configuredUrl = process.env.APPS_SCRIPT_CATALOG_URL;
  if (!configuredUrl) {
    return jsonResponse({ detail: "La URL de Apps Script no está configurada." }, 503);
  }

  let catalogUrl;
  try {
    catalogUrl = new URL(configuredUrl);
  } catch {
    return jsonResponse({ detail: "La URL de Apps Script no es válida." }, 503);
  }
  if (catalogUrl.protocol !== "http:" && catalogUrl.protocol !== "https:") {
    return jsonResponse(
      { detail: "La URL de Apps Script debe usar HTTP o HTTPS." },
      503,
    );
  }

  let response;
  try {
    response = await fetch(catalogUrl, { cache: "no-store" });
  } catch {
    return jsonResponse({ detail: "No se pudo conectar con Apps Script." }, 502);
  }

  if (response.status === 404) {
    return jsonResponse({ detail: "El catálogo aún no está publicado." }, 404);
  }
  if (!response.ok) {
    return jsonResponse(
      { detail: `Apps Script respondió con HTTP ${response.status}.` },
      502,
    );
  }

  let catalog;
  try {
    catalog = await response.json();
  } catch {
    return jsonResponse(
      { detail: "Apps Script devolvió una respuesta JSON inválida." },
      502,
    );
  }

  if (
    !catalog ||
    typeof catalog !== "object" ||
    !Array.isArray(catalog.products)
  ) {
    return jsonResponse(
      {
        detail:
          "La respuesta de Apps Script no contiene una lista de productos válida.",
      },
      502,
    );
  }

  return jsonResponse(catalog, 200);
}
