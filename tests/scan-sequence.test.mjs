import { test } from "node:test";
import assert from "node:assert/strict";
import { scanSequence } from "../lib/scan-sequence.ts";
import { barcodeView } from "../lib/barcode-view.ts";

test("Okunamayan kareler uzun odak kaybında bile aynı kodun kilidini açmaz", () => {
  const frame = scanSequence();
  assert.equal(frame(["A"], 0), undefined);
  assert.equal(frame(["A"], 90), "A");
  for (let time = 180; time < 15000; time += 90)
    assert.equal(frame([], time), undefined);
  assert.equal(frame(["A"], 15000), undefined);
  assert.equal(frame(["A"], 15090), undefined);
  assert.equal(frame.held(), "A");
});

test("Sabit kod bir kez, iki ayrı çıkarıp gösterme sonrasında toplam üç kez okunur", () => {
  const frame = scanSequence();
  const results = [];
  let time = 0;
  function show(code, frames, clear = false) {
    for (let i = 0; i < frames; i++) {
      const result = frame(code ? [code] : [], time, clear);
      if (result) results.push(result);
      time += 90;
    }
  }
  show("A", 115);
  show("", 3, true);
  show("A", 5);
  show("", 3, true);
  time += 5000;
  show("", 2, true);
  show("A", 5);
  show("", 3, true);
  frame.interrupt();
  show("", 3, true);
  show("A", 4);
  assert.deepEqual(results, ["A"]);
  for (let i = 0; i < 2; i++) {
    show("", 5, true);
    assert.equal(frame.held(), "");
    show("A", 10);
  }
  assert.deepEqual(results, ["A", "A", "A"]);
});

test("Farklı kodlar beklemeden doğrulanır, birden çok kod ve tek karelik hatalar atlanır", () => {
  const frame = scanSequence();
  const results = [
    ["A"],
    ["A"],
    ["A", "B"],
    ["A", "B"],
    ["X"],
    ["B"],
    ["B"],
    ["A"],
    ["A"],
  ]
    .map((list, i) => frame(list, i * 90))
    .filter(Boolean);
  assert.deepEqual(results, ["A", "B", "A"]);
  frame(["X"], 800);
  assert.equal(frame(["X"], 3200), undefined);
  frame.interrupt();
  assert.equal(frame(["X"], 3300), undefined);
});

test("Kısa odak kaybından sonra aynı barkod ikinci bağımsız karede doğrulanır", () => {
  const frame = scanSequence();
  assert.equal(frame(["A"], 0), undefined);
  assert.equal(frame([], 120), undefined);
  assert.equal(frame(["A"], 240), "A");
  assert.equal(frame(["A"], 320), undefined);
  assert.equal(frame(["B"], 400), undefined);
  assert.equal(frame([], 520), undefined);
  assert.equal(frame([], 640), undefined);
  assert.equal(frame(["B"], 760), undefined);
  assert.equal(frame(["C"], 840), undefined);
  assert.equal(frame(["B"], 940), undefined);
  assert.equal(frame(["B"], 1020), "B");
});

test("Yavaş telefonda iki eşleşen okuma doğrulanır, farklı veya eski kod doğrulanmaz", () => {
  const frame = scanSequence();
  assert.equal(frame(["A"], 0), undefined);
  assert.equal(frame(["A"], 800), "A");
  assert.equal(frame(["A"], 1600), undefined);
  assert.equal(frame(["B"], 2000), undefined);
  assert.equal(frame(["B"], 3500), undefined);
  assert.equal(frame(["C"], 3900), undefined);
  assert.equal(frame(["B"], 4300), undefined);
  assert.equal(frame(["B"], 5000), "B");
});

function image(inside, outside, scale = 1) {
  const width = 200 * scale,
    height = 100 * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / scale;
      const value =
        u >= 36 && u < 164 && y >= 20 * scale && y < 80 * scale
          ? inside(u)
          : outside;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}
test("Görüntü denetimi bulanık etiketi, pozlama değişimini ve kapanmış kamerayı boş saymaz", () => {
  const printed = image((x) => (x % 8 < 4 ? 20 : 236), 236);
  const removed = barcodeView(printed, {
    topLeft: { x: 36, y: 20 },
    topRight: { x: 164, y: 20 },
    bottomLeft: { x: 36, y: 80 },
    bottomRight: { x: 164, y: 80 },
  });
  assert.equal(removed(printed), false);
  for (const [ink, edge] of [
    [128, 236],
    [75, 145],
    [175, 240],
    [51, 89],
    [181, 227],
  ]) {
    assert.equal(removed(image(() => ink, edge, 2)), false);
  }
  const closer = image(() => 158, 240);
  for (let y = 20; y < 80; y++) {
    for (let x = 24; x < 176; x++) {
      const i = 4 * (200 * y + x);
      closer.data.fill(158, i, i + 3);
    }
  }
  assert.equal(removed(closer), false);
  assert.equal(removed(image(() => 0, 0)), false);
  for (const brightness of [45, 128, 245]) {
    assert.equal(removed(image(() => brightness, brightness, 2)), true);
  }
});
