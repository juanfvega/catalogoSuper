export function getProductImage(product) {
  if (typeof product.imagen_url !== "string" || product.imagen_url.trim() === "") {
    return null;
  }

  const image = product.imagen_url.trim();
  try {
    if (new URL(image).protocol === "https:") {
      return image;
    }
  } catch {
    // Invalid URLs are treated like unsupported image references.
  }

  if (/^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(image)) {
    return `/images/${image}`;
  }

  return null;
}
