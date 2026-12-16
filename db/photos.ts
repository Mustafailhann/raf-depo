export function productImageKey(owner: string, id: string) {
  return "products/" + encodeURIComponent(owner) + "/" + id + ".jpg";
}
// The browser only exports a resized JPEG of the approved crop.
export function jpegBytes(value: string) {
  if (!value.startsWith("data:image/jpeg;base64,") || value.length > 500000)
    return null;
  try {
    const image = Uint8Array.from(atob(value.slice(23)), (c) =>
      c.charCodeAt(0),
    );
    const n = image.length;
    if (
      n < 100 ||
      image[0] !== 255 ||
      image[1] !== 216 ||
      image[2] !== 255 ||
      image[n - 2] !== 255 ||
      image[n - 1] !== 217
    )
      return null;
    return image;
  } catch {
    return null;
  }
}
