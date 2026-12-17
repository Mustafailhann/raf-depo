import test from "node:test";
import assert from "node:assert/strict";
import { readLabel } from "../lib/read-label.ts";
import { currentStock } from "../lib/stock.ts";
import { jpegBytes } from "../db/photos.ts";
const read = (...values) =>
  readLabel(
    values.map((text, i) => ({
      text,
      conf: 95,
      box: { x: 0.12, y: i * 0.08, w: 0.4, h: 0.045 },
    })),
  );
test("Model kodu, hız sınıfı ve ürün adı ayrılır", () => {
  const item = read(
    "EVEREST",
    "EWR-F303",
    "Wireless N300",
    "Easy Setup",
    "Wi Fi Router",
    "300 Mbps Wireless",
    "Wireless WAN",
  );
  assert.equal(item.brand, "Everest");
  assert.equal(item.model, "EWR-F303");
  assert.equal(item.productName, "Wireless N300 Wi-Fi Router");
});
test("Port sayısı model kodu olarak kullanılmaz", () => {
  const item = read("TP-Link", "8-Port Desktop Switch", "LS1008", "LiteWave");
  assert.equal(item.model, "LS1008");
  assert.equal(item.productName, "8-Port Desktop Switch");
});
test("Kutudaki iki satırlı ürün adı marka ve modelden ayrılır", () => {
  const item = read(
    "Ideal for",
    "Basic",
    "TP – link",
    "8-Port Gigabit",
    "Desktop Switch",
    "LiteWave",
    "LS1008G",
  );
  assert.equal(item.brand, "TP-Link");
  assert.equal(item.model, "LS1008G");
  assert.equal(item.productName, "8-Port Gigabit Desktop Switch");
  assert.equal(read("Ideal for", "Basic", "Networks", "8-Port Gigabit").brand, "");
});
test("Hız satırı ürün adına girer ve bozuk seri yazısı model sayılmaz", () => {
  const lines = ["Ba", "8-Port 10/100Mbps", "Desktop Switch", "LitewW-m3"];
  const partial = read(...lines);
  assert.equal(partial.brand, "");
  assert.equal(partial.model, "");
  assert.equal(partial.productName, "8-Port 10/100Mbps Desktop Switch");
  const complete = read("tp-link", ...lines, "LS1008");
  assert.equal(complete.brand, "TP-Link");
  assert.equal(complete.model, "LS1008");
  assert.equal(complete.productName, partial.productName);
});
test("Seri numarası ve kamera model kodu farklıdır", () => {
  const item = read(
    "HIKVISION",
    "4 MP IP Camera",
    "Model: DS-2CD2043G2-I",
    "S/N: 2026NT543987",
  );
  assert.equal(item.brand, "Hikvision");
  assert.equal(item.model, "DS-2CD2043G2-I");
  assert.equal(item.productName, "4 MP IP Camera");
  assert.equal(read("S/N: 2026NT543987", "MAC: AB71299").model, "");
});
test("Türkçe etiketlerde daha önce görülmemiş bir marka da okunur", () => {
  const item = read(
    "Marka: Alptek",
    "Ürün adı: Dış Mekan Kamerası",
    "Model Kodu: NC-101",
  );
  assert.equal(item.brand, "Alptek");
  assert.equal(item.model, "NC-101");
  assert.equal(item.productName, "Dış Mekan Kamerası");
});
test("Görsel ve ad sonraki girişler ile stok çıkışında korunur", () => {
  const sample = { brand: "Alptek", model: "NC-101", shelf: "A", kind: "in" };
  const history = [
    { ...sample, id: 1, code: "A", productName: "Kamera", photoId: "original" },
    { ...sample, id: 2, code: "B" },
    { ...sample, id: 3, kind: "out", code: "A" },
  ];
  const first = currentStock(history).list[0];
  assert.equal(first.count, 1);
  assert.equal(first.photoId, "original");
  assert.equal(first.productName, "Kamera");
  const second = currentStock([
    ...history,
    { ...sample, id: 4, code: "B", kind: "edit", photoId: "replacement" },
  ]).list[0];
  assert.equal(second.photoId, "replacement");
  assert.equal(second.productName, "Kamera");
});
test("Geçersiz resimler reddedilir", () => {
  for (const value of [
    "",
    "data:text/plain;base64,AAAA",
    "data:image/jpeg;base64,/9j/",
  ])
    assert.equal(jpegBytes(value), null);
});
