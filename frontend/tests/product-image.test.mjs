import assert from "node:assert/strict";
import { test } from "node:test";
import { getProductImage } from "../app/product-image.js";

test("uses a trimmed HTTPS imagen_url directly", () => {
  assert.equal(
    getProductImage({ imagen_url: " https://images.example.com/product.png " }),
    "https://images.example.com/product.png",
  );
});

test("resolves supported local image filenames from /images/", () => {
  for (const filename of [
    "7791620187761.webp",
    "product.jpg",
    "product.jpeg",
    "product.PNG",
  ]) {
    assert.equal(
      getProductImage({ imagen_url: filename }),
      `/images/${filename}`,
    );
  }
});

test("returns no image for invalid URLs, paths, or unsupported references", () => {
  for (const product of [
    { imagen_url: null },
    { imagen_url: "  " },
    { imagen_url: "http://images.example.com/product.png" },
    { imagen_url: "https:// not-a-valid-url" },
    { imagen_url: "../archivo.webp" },
    { imagen_url: "folder/product.webp" },
    { imagen_url: "folder\\product.webp" },
    { imagen_url: "product.gif" },
    { imagen_url: "imagen.webp?size=large" },
    { imagen: "https://images.example.com/legacy.png" },
  ]) {
    assert.equal(getProductImage(product), null);
  }
});
