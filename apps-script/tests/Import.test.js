const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const tests = [];
function test(name, run) {
  tests.push({ name, run });
}

const importerSource = fs.readFileSync(
  path.join(__dirname, "..", "Import.gs"),
  "utf8",
);

function createImporter(rows) {
  const requests = [];
  const context = {
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) =>
          ({
            IMPORT_API_URL: "https://api.example.com/imports",
            IMPORT_API_TOKEN: "test-token",
          })[key] || null,
      }),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getActiveSheet: () => ({
          getDataRange: () => ({ getValues: () => rows }),
        }),
        toast: () => {},
      }),
    },
    UrlFetchApp: {
      fetch: (endpoint, options) => {
        requests.push({ endpoint, options });
        return {
          getResponseCode: () => 202,
          getContentText: () =>
            JSON.stringify({ operation_id: "test-operation", status: "received" }),
        };
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(importerSource, context);

  return { context, requests };
}

function createPublicCatalogEndpoint(rows) {
  let writeCount = 0;
  const context = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getActiveSheet: () => ({
          getDataRange: () => ({
            getValues: () => rows,
            setValues: () => {
              writeCount++;
            },
          }),
        }),
      }),
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (content) => ({
        content,
        setMimeType: (mimeType) => ({ content, mimeType }),
      }),
    },
  };
  vm.createContext(context);
  vm.runInContext(importerSource, context);

  return {
    context,
    getWriteCount: () => writeCount,
  };
}

function runImport(rows) {
  const importer = createImporter(rows);
  importer.context.importCatalogSnapshot();
  return importer.requests;
}

const headers = [
  "codigo",
  "nombre",
  "categoria",
  "precio",
  "stock",
  "vigente",
  "imagen_url",
];

function productRow(code, vigente, imagenUrl) {
  return [code, "Producto de prueba", "Categoría", 10, 2, vigente, imagenUrl];
}

test("normalizes SI/NO and sends empty image as null", () => {
  const requests = runImport([
    headers,
    productRow("PROD-001", " si ", ""),
    productRow("PROD-002", "no ", "   "),
  ]);
  const snapshot = JSON.parse(requests[0].options.payload).productos;

  assert.equal(snapshot[0].vigente, true);
  assert.equal(snapshot[1].vigente, false);
  assert.equal(snapshot[0].imagen_url, null);
  assert.equal(snapshot[1].imagen_url, null);
});

test("preserves checkbox values for vigente", () => {
  const requests = runImport([
    headers,
    productRow("PROD-001", true, ""),
    productRow("PROD-002", false, ""),
  ]);
  const snapshot = JSON.parse(requests[0].options.payload).productos;

  assert.equal(snapshot[0].vigente, true);
  assert.equal(snapshot[1].vigente, false);
});

test("public GET returns only published products as JSON", () => {
  const endpoint = createPublicCatalogEndpoint([
    [...headers, "costo_interno"],
    [
      ...productRow(
        "PROD-001",
        true,
        "https://images.example.com/product.jpg",
      ),
      5,
    ],
    [...productRow("PROD-002", false, ""), 6],
  ]);
  const response = endpoint.context.doGet();
  const catalog = JSON.parse(response.content);

  assert.equal(response.mimeType, "application/json");
  assert.deepEqual(
    Array.from(catalog.products, (product) => product.codigo),
    ["PROD-001"],
  );
  assert.equal(
    catalog.products[0].imagen_url,
    "https://images.example.com/product.jpg",
  );
  assert.deepEqual(Object.keys(catalog.products[0]), [
    "codigo",
    "nombre",
    "categoria",
    "precio",
    "stock",
    "imagen_url",
    "vigente",
  ]);
  assert.equal(endpoint.getWriteCount(), 0);
});

test("public GET accepts SI/NO and never writes to the sheet", () => {
  const endpoint = createPublicCatalogEndpoint([
    headers,
    productRow("PROD-001", "SI", ""),
    productRow("PROD-002", "NO", ""),
  ]);

  const response = endpoint.context.doGet();
  const catalog = JSON.parse(response.content);

  assert.deepEqual(
    Array.from(catalog.products, (product) => product.codigo),
    ["PROD-001"],
  );
  assert.equal(endpoint.getWriteCount(), 0);
});

test("preserves HTTPS URLs and allowed image filename references", () => {
  const references = [
    "https://images.example.com/product.png",
    "Foto-Producto.JPG",
    "product.JPEG",
    "product.webp",
  ];
  const requests = runImport([
    headers,
    ...references.map((image, index) =>
      productRow("PROD-00" + (index + 1), "SI", image),
    ),
  ]);
  const snapshot = JSON.parse(requests[0].options.payload).productos;

  assert.deepEqual(
    snapshot.map((product) => product.imagen_url),
    references,
  );
});

test("rejects invalid vigente with the sheet row before sending", () => {
  const importer = createImporter([
    headers,
    productRow("PROD-001", "SI", ""),
    productRow("PROD-002", "maybe", ""),
  ]);

  assert.throws(
    () => importer.context.importCatalogSnapshot(),
    /vigente en la fila 3 debe ser SI, NO o una casilla de verificación/,
  );
  assert.equal(importer.requests.length, 0);
});

test("rejects invalid image references with the sheet row before sending", () => {
  const invalidReferences = [
    "http://images.example.com/product.jpg",
    "https://",
    "https://images.example.com:99999/product.jpg",
    "product.gif",
  ];
  for (const image of invalidReferences) {
    const importer = createImporter([
      headers,
      productRow("PROD-001", "SI", ""),
      productRow("PROD-002", "NO", image),
    ]);

    assert.throws(
      () => importer.context.importCatalogSnapshot(),
      /imagen_url de la fila 3 debe ser una URL HTTPS válida/,
    );
    assert.equal(importer.requests.length, 0);
  }
});

tests.forEach(({ name, run }) => {
  try {
    run();
    console.log("ok - " + name);
  } catch (error) {
    console.error("not ok - " + name);
    console.error(error);
    process.exitCode = 1;
  }
});
