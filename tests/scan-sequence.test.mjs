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
  frame([], 3300);
  frame([], 3700);
  frame(["A"], 4000);
  assert.equal(frame(["A"], 4200), "A");
});
test("Sabit barkod bir kez, kadrajdan çıkarılıp tekrar gösterilen aynı barkod her seferinde sayılır", () => {
  const frame = scanSequence();
  const results = [];
  let time = 0;
  function show(code, frames) {
    for (let i = 0; i < frames; i++) {
      const result = frame(code ? [code] : [], time);
      if (result) results.push(result);
      time += 170;
    }
  }
  show("A", 60);
  assert.deepEqual(results, ["A"]);
  show("", 1);
  time += 5000;
  show("", 1);
  show("A", 8);
  assert.deepEqual(results, ["A"]);
  for (let i = 0; i < 2; i++) {
    show("", 6);
    show("A", 10);
  }
  assert.deepEqual(results, ["A", "A", "A"]);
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
