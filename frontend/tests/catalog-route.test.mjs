import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { GET } from "../app/api/catalog/route.js";

const originalFetch = globalThis.fetch;
const originalCatalogUrl = process.env.APPS_SCRIPT_CATALOG_URL;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalCatalogUrl === undefined) {
    delete process.env.APPS_SCRIPT_CATALOG_URL;
  } else {
    process.env.APPS_SCRIPT_CATALOG_URL = originalCatalogUrl;
  }
});

test("returns the catalog from Apps Script in the agreed format", async () => {
  const catalog = {
    version_id: 3,
    products: [{ codigo: "PROD-001", vigente: true }],
  };
  process.env.APPS_SCRIPT_CATALOG_URL =
    "https://script.google.com/macros/s/test/exec";
  globalThis.fetch = async (url, options) => {
    assert.equal(url.href, process.env.APPS_SCRIPT_CATALOG_URL);
    assert.equal(options.cache, "no-store");
    return Response.json(catalog);
  };

  const response = await GET();

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), catalog);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("fetches updated catalog data on each request", async () => {
  process.env.APPS_SCRIPT_CATALOG_URL = "https://script.google.com/test";
  const catalogs = [
    {
      products: [
        {
          codigo: "PROD-001",
          precio: 6500,
          imagen_url: "https://images.example.com/product.png",
          vigente: true,
        },
      ],
    },
    {
      products: [
        {
          codigo: "PROD-001",
          precio: 7000,
          imagen_url: "https://images.example.com/product.png",
          vigente: false,
        },
      ],
    },
  ];
  let fetchCount = 0;
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.cache, "no-store");
    return Response.json(catalogs[fetchCount++]);
  };

  const firstResponse = await GET();
  const secondResponse = await GET();

  assert.equal(fetchCount, 2);
  assert.equal((await firstResponse.json()).products[0].precio, 6500);
  assert.deepEqual((await secondResponse.json()).products, catalogs[1].products);
});

test("preserves the unpublished catalog 404", async () => {
  process.env.APPS_SCRIPT_CATALOG_URL = "https://script.google.com/test";
  globalThis.fetch = async () => new Response(null, { status: 404 });

  const response = await GET();

  assert.equal(response.status, 404);
  assert.match((await response.json()).detail, /no está publicado/i);
});

test("returns an identifiable error for an upstream HTTP failure", async () => {
  process.env.APPS_SCRIPT_CATALOG_URL = "https://script.google.com/test";
  globalThis.fetch = async () => new Response("upstream failure", { status: 500 });

  const response = await GET();
  const body = await response.json();

  assert.equal(response.status, 502);
  assert.match(body.detail, /HTTP 500/);
  assert.equal("products" in body, false);
});

test("returns an identifiable error when Apps Script cannot be reached", async () => {
  process.env.APPS_SCRIPT_CATALOG_URL = "https://script.google.com/test";
  globalThis.fetch = async () => {
    throw new TypeError("network failure");
  };

  const response = await GET();
  const body = await response.json();

  assert.equal(response.status, 502);
  assert.match(body.detail, /no se pudo conectar/i);
  assert.equal("products" in body, false);
});

test("rejects a successful response that does not contain a products array", async () => {
  process.env.APPS_SCRIPT_CATALOG_URL = "https://script.google.com/test";
  globalThis.fetch = async () => Response.json({ products: "not-an-array" });

  const response = await GET();
  const body = await response.json();

  assert.equal(response.status, 502);
  assert.match(body.detail, /lista de productos válida/i);
  assert.equal("products" in body, false);
});
