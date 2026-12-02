export function getProductImage(product) {
  if (typeof product.imagen_url !== "string" || product.imagen_url.trim() === "") {
    return null;
  }

  const image = product.imagen_url.trim();
  if (/^https:\/\/\S+$/i.test(image)) {
    return image;
  }

  return null;
}
