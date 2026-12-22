const pattern = /^(?:LOGOS|RAF)-[0-9A-F]{16}$/;

export function isGeneratedBarcode(code: string) {
  return pattern.test(code);
}

export function createBarcode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "LOGOS-" + Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("").toUpperCase();
}
