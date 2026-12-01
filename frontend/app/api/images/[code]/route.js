import { NextResponse } from "next/server";
import { getCatalogApiUrl } from "../../../../lib/api.js";

const PRODUCT_CODE_PATTERN = /^[A-Z0-9-]{3,20}$/;

export async function GET(_request, context) {
  const { code } = await context.params;
  if (!PRODUCT_CODE_PATTERN.test(code)) {
    return NextResponse.json({ detail: "Código de producto inválido." }, { status: 400 });
  }

  let imageUrl;
  try {
    imageUrl = getCatalogApiUrl(`/images/${code}`);
  } catch {
    return NextResponse.json(
      { detail: "La API del catálogo no está configurada correctamente." },
      { status: 503 },
    );
  }

  let response;
  try {
    response = await fetch(imageUrl, { cache: "no-store" });
  } catch {
    return NextResponse.json(
      { detail: "No se pudo conectar con la API de imágenes." },
      { status: 502 },
    );
  }

  return new Response(response.body, {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "public, max-age=300",
    },
  });
}
