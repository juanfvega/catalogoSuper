import assert from "node:assert/strict";
import { test } from "node:test";
import { getProductImage } from "../app/product-image.js";

test("uses a trimmed HTTPS imagen_url directly", () => {
  assert.equal(
    getProductImage({ imagen_url: " https://images.example.com/product.png " }),
    "https://images.example.com/product.png",
  );
});

test("returns no image for empty or unsupported references", () => {
  for (const product of [
    { imagen_url: null },
    { imagen_url: "  " },
    { imagen_url: "http://images.example.com/product.png" },
    { imagen_url: "product.png" },
    { imagen: "https://images.example.com/legacy.png" },
  ]) {
    assert.equal(getProductImage(product), null);
  }
});
