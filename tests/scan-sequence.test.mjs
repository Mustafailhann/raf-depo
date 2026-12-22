import { test } from "node:test";
import assert from "node:assert/strict";
import { scanSequence } from "../lib/scan-sequence.ts";

test("Kadrajda kalan barkod ve kısa odak kaybı ikinci kez sayılmaz", () => {
  const frame = scanSequence();
  assert.equal(frame(["A"], 0), undefined);
  assert.equal(frame(["A"], 160), "A");
  assert.equal(frame(["A"], 2000), undefined);
  frame([], 2200);
  frame([], 2450);
  assert.equal(frame(["A"], 2590), undefined);
  assert.equal(frame(["A"], 2750), undefined);
  frame([], 2900);
  frame([], 3700);
  frame(["A"], 4000);
  assert.equal(frame(["A"], 4200), "A");
});
test("Farklı kodlar sırayla okunur, birden çok kodlu veya kararsız kareler atlanır", () => {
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
    .map((list, i) => frame(list, i * 160))
    .filter(Boolean);
  assert.deepEqual(results, ["A", "B", "A"]);
});
