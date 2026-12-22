import assert from "node:assert/strict";
import test from "node:test";
import { hasGlare } from "../lib/glare.ts";

function check(fn, w = 390, h = 660) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const index = (y * w + x) * 4;
      pixels[index] = pixels[index + 1] = pixels[index + 2] = fn(x, y);
      pixels[index + 3] = 255;
    }
  return hasGlare(pixels, w, h);
}

test("Düz beyaz kutu ve siyah etiket baskısı parlama değildir", () => {
  assert.equal(
    check(() => 255),
    false,
  );
  assert.equal(
    check((x, y) => (y % 60 < 24 && x % 11 < 5 ? 27 : 255)),
    false,
  );
  assert.equal(
    check((x, y) => ((x + y) % 2 ? 212 : 238)),
    false,
  );
});
test("Tek bir küçük yansıma fotoğrafı reddetmez", () => {
  assert.equal(
    check((x, y) => (x < 9 && y < 10 ? 255 : 190)),
    false,
  );
});
test("Dokulu ve geniş parlama, kutunun kenarında da algılanır", () => {
  assert.equal(
    check((x, y) =>
      x < 70 && y > 452 && y < 540 ? ((x + y) % 3 === 1 ? 254 : 227) : 202,
    ),
    true,
  );
});
test("Flaşın düz yüzeyde bıraktığı parlak leke algılanır", () => {
  assert.equal(
    check(
      (x, y) => 194 + 75 * Math.exp(-((x - 195) ** 2 + (y - 260) ** 2) / 2700),
    ),
    true,
  );
});
