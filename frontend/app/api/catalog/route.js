import { NextResponse } from "next/server";
import { getCatalogApiUrl } from "../../../lib/api.js";

export const dynamic = "force-dynamic";

export async function GET() {
  let catalogUrl;
  try {
    catalogUrl = getCatalogApiUrl("/catalog");
  } catch {
    return NextResponse.json(
      { detail: "La API del catálogo no está configurada correctamente." },
      { status: 503 },
    );
  }

  let response;
  try {
    response = await fetch(catalogUrl, { cache: "no-store" });
  } catch {
    return NextResponse.json(
      { detail: "No se pudo conectar con la API del catálogo." },
      { status: 502 },
    );
  }

  return new Response(response.body, {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    },
  });
}
