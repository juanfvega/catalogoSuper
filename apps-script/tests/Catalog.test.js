const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const tests = [];
function test(name, run) {
  tests.push({ name, run });
}

const catalogSource = fs.readFileSync(
  path.join(__dirname, "..", "Catalog.gs"),
  "utf8",
);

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
  vm.runInContext(catalogSource, context);

  return {
    context,
    getWriteCount: () => writeCount,
  };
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

test("public GET preserves public image references and sheet values", () => {
  const endpoint = createPublicCatalogEndpoint([
    headers,
    productRow("PROD-001", true, "https://images.example.com/product.png"),
    productRow("PROD-002", true, "product.webp"),
  ]);

  const response = endpoint.context.doGet();
  const catalog = JSON.parse(response.content);

  assert.deepEqual(
    Array.from(catalog.products, (product) => product.imagen_url),
    ["https://images.example.com/product.png", "product.webp"],
  );
  assert.equal(catalog.products[0].precio, 10);
  assert.equal(catalog.products[0].stock, 2);
  assert.equal(endpoint.getWriteCount(), 0);
});

test("public GET rejects invalid publication values", () => {
  const endpoint = createPublicCatalogEndpoint([
    headers,
    productRow("PROD-001", "maybe", ""),
  ]);

  assert.throws(
    () => endpoint.context.doGet(),
    /vigente en la fila 2 debe ser SI, NO o una casilla de verificación/,
  );
  assert.equal(endpoint.getWriteCount(), 0);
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
