import test from "node:test";
import assert from "node:assert/strict";
import { readLabel } from "../lib/read-label.ts";
import { packageDetails, readableLines } from "../lib/package-details.ts";

const lines = (...values) =>
  values.map((text, i) => ({
    text,
    conf: 96,
    box: { x: 0.1, y: 0.04 + i * 0.085, w: 0.25, h: 0.03 },
  }));
test("Pano kutusundaki ölçü, IP sınıfı, rozet ve marka birbirine karışmaz", () => {
  for (const name of ["PLASTİK PANO", "PLASTIK PANO", "Plastik Pano"]) {
    const sample = lines(
      "HF",
      "Mutlusan®",
      "HALOGEN",
      "electric",
      "FREE",
      "IP65",
      "20x30x13",
      name,
      "1 adet",
      "mutlusan.com.tr",
      "yeniliği hisset, ışığa yön ver",
    );
    const label = readLabel(sample);
    assert.equal(label.brand, "Mutlusan");
    assert.equal(label.model, "");
    assert.equal(label.productName, "Plastik Pano");
    assert.deepEqual(packageDetails(sample), {
      size: "20x30x13",
      protection: "IP65",
    });
  }
});
test("Farklı ürünün ölçüsü adı ve gerçek model kodundan ayrılır", () => {
  const sample = lines(
    "Legrand",
    "PLASTİK PANO 30 × 40 × 15 cm",
    "IP 54",
    "Model: XL-450",
    "S/N: DA-5431",
  );
  assert.deepEqual(packageDetails(sample), {
    size: "30x40x15 cm",
    protection: "IP54",
  });
  const { brand, productName, model } = readLabel(sample);
  assert.deepEqual(
    { brand, productName, model },
    { brand: "Legrand", productName: "Plastik Pano", model: "XL-450" },
  );
});
test("Slogan veya teknik özellik tek başına marka ve model olamaz", () => {
  const sample = lines(
    "electric",
    "HALOGEN FREE",
    "IP65",
    "1P65",
    "IPG5",
    "20X30X13",
    "1 adet",
    "www.example.com.tr",
  );
  const { brand, productName, model } = readLabel(sample);
  assert.deepEqual([brand, productName, model], ["", "", ""]);
});
test("Birbiriyle çelişen iki ölçü veya model otomatik seçilmez", () => {
  const sample = lines(
    "Model: QX-123",
    "Model: QX-128",
    "20x30x13",
    "20x30x15",
  );
  assert.equal(readLabel(sample).model, "");
  assert.equal(packageDetails(sample).size, "");
});
test("Düşük güvenli model ve kutu deseni dışarıda kalır", () => {
  const input = lines(
    "Model: AB-200",
    ".....",
    "::::",
    "Mutlusan",
    "Mutlusan®",
    "IP65",
  );
  input[0].conf = 69;
  input[3].conf = 43;
  const items = readableLines(input);
  assert.equal(readLabel(items).model, "");
  assert.deepEqual(
    items.map((l) => l.text),
    ["Model: AB-200", "Mutlusan®", "IP65"],
  );
});
test("IP etiketleri ve ölçüler kod alanına taşınmaz", () => {
  for (const token of [
    "IP65",
    "IP 65",
    "IP67",
    "IPX8",
    "IK10",
    "20x30x13",
    "30X40X15cm",
    "12 × 24 × 7",
  ]) {
    assert.equal(readLabel(lines(token)).model, "", token);
    assert.equal(readLabel(lines("Model: " + token)).model, "", token);
  }
});
