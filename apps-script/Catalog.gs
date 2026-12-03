function doGet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var products = buildPublicCatalog_(sheet.getDataRange().getValues()).filter(
    function (product) {
      return product.vigente;
    }
  );

  return ContentService.createTextOutput(
    JSON.stringify({ products: products })
  ).setMimeType(ContentService.MimeType.JSON);
}

function buildPublicCatalog_(values) {
  if (!values || values.length === 0) {
    throw new Error("La hoja activa está vacía.");
  }

  var headers = values[0].map(function (value) {
    return String(value).trim();
  });
  var requiredHeaders = [
    "codigo",
    "nombre",
    "categoria",
    "precio",
    "stock",
    "vigente",
  ];
  var columnIndexes = {};

  headers.forEach(function (header, index) {
    if (header === "imagen_url" || requiredHeaders.indexOf(header) !== -1) {
      if (Object.prototype.hasOwnProperty.call(columnIndexes, header)) {
        throw new Error("La columna " + header + " aparece más de una vez.");
      }
      columnIndexes[header] = index;
    }
  });
  requiredHeaders.forEach(function (header) {
    if (!Object.prototype.hasOwnProperty.call(columnIndexes, header)) {
      throw new Error("Falta la columna obligatoria: " + header + ".");
    }
  });

  var lastPopulatedRow = values.length - 1;
  while (lastPopulatedRow > 0 && isBlankRow_(values[lastPopulatedRow])) {
    lastPopulatedRow--;
  }

  var products = [];
  var encounteredBlankRow = false;
  for (var rowIndex = 1; rowIndex <= lastPopulatedRow; rowIndex++) {
    var row = values[rowIndex];
    if (isBlankRow_(row)) {
      encounteredBlankRow = true;
      continue;
    }
    if (encounteredBlankRow) {
      throw new Error(
        "Hay una fila vacía antes de otros productos (fila " +
          (rowIndex + 1) +
          "). Elimínala o completa el bloque de productos."
      );
    }

    var sheetRow = rowIndex + 1;
    var imageUrl = normalizeImageReference_(
      Object.prototype.hasOwnProperty.call(columnIndexes, "imagen_url")
        ? row[columnIndexes.imagen_url]
        : null,
      sheetRow
    );
    var vigente = normalizeVigente_(row[columnIndexes.vigente], sheetRow);

    products.push({
      codigo: sheetText_(row[columnIndexes.codigo]),
      nombre: sheetText_(row[columnIndexes.nombre]),
      categoria: sheetText_(row[columnIndexes.categoria]),
      precio: row[columnIndexes.precio],
      stock: row[columnIndexes.stock],
      imagen_url: imageUrl,
      vigente: vigente,
    });
  }

  return products;
}

function normalizeVigente_(value, rowNumber) {
  if (typeof value === "boolean") {
    return value;
  }

  var normalized = sheetText_(value).toUpperCase();
  if (normalized === "SI") {
    return true;
  }
  if (normalized === "NO") {
    return false;
  }
  throw new Error(
    "El valor de vigente en la fila " +
      rowNumber +
      " debe ser SI, NO o una casilla de verificación."
  );
}

function normalizeImageReference_(value, rowNumber) {
  if (isBlankCell_(value)) {
    return null;
  }

  var image = String(value).trim();
  var isFilename = /^[a-z0-9][a-z0-9._-]*\.(?:jpg|jpeg|png|webp)$/i.test(
    image
  );
  if (isValidHttpsUrl_(image) || isFilename) {
    return image;
  }

  throw new Error(
    "imagen_url de la fila " +
      rowNumber +
      " debe ser una URL HTTPS válida, un nombre terminado en .jpg, .jpeg, " +
      ".png o .webp, o estar vacía."
  );
}

function isValidHttpsUrl_(value) {
  var match = value.match(
    /^https:\/\/(\[[0-9a-f:.]+\]|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?))*)(?::(\d+))?(?:[/?#][^\s]*)?$/i
  );
  if (!match) {
    return false;
  }

  return match[2] === undefined || Number(match[2]) <= 65535;
}

function isBlankRow_(row) {
  return row.every(isBlankCell_);
}

function isBlankCell_(value) {
  return (
    value === null ||
    value === "" ||
    (typeof value === "string" && value.trim() === "")
  );
}

function sheetText_(value) {
  return value === null || typeof value === "undefined"
    ? ""
    : String(value).trim();
}
