import { test } from "node:test";
import assert from "node:assert/strict";
import {
  countBarcodes,
  csvField,
  currentStock,
  isRetailBarcode,
  isSharedBarcode,
  modelKey,
  stockQuantity,
  validCode,
} from "../lib/stock.ts";

function scan(id, code, overrides = {}) {
  return {
    id,
    code,
    version: 1,
    brand: "Hikvision",
    model: "DS-2CD2043G2-I",
    kind: "in",
    shelf: "A-03",
    time: id,
    ...overrides,
  };
}
test("İki barkod tek modelde iki cihaz sayılır", () => {
  const a = scan(1, "001"),
    b = scan(2, "002", {
      brand: " HİKVİSİON ",
      model: "ds-2cd2043g2-i",
      shelf: "B-04",
    });
  const stock = currentStock([a, b]);
  assert.equal(stock.list.length, 1);
  assert.equal(stock.products.get(modelKey(a)).count, 2);
  assert.equal(stock.units.get("001").code, "001");
  assert.deepEqual(stock.list[0].shelves, ["A-03", "B-04"]);
});
test("Aynı barkod stokta bir kez sayılır, çıkış ve iade son duruma yansır", () => {
  const a = scan(1, "KAM-001"),
    b = scan(2, "KAM-002");
  const log = [a, b, b];
  assert.equal(currentStock(log).total, 2);
  log.push(scan(3, a.code, { kind: "out", version: 2 }));
  assert.equal(currentStock(log).total, 1);
  log.push(scan(4, a.code, { version: 3 }));
  assert.equal(currentStock(log).total, 2);
});
test("Aynı marka farklı modeller ayrı tutulur, düzeltme toplamı değiştirmez", () => {
  const events = [scan(1, "A"), scan(2, "B", { model: "DS-2" })];
  assert.equal(currentStock(events).list.length, 2);
  events.push(scan(3, "B", { version: 2, kind: "edit" }));
  const result = currentStock(events);
  assert.equal(result.list.length, 1);
  assert.equal(result.total, 2);
});
test("Barkod metindir, farklı baştaki sıfırlar korunur", () => {
  assert.equal(currentStock([scan(1, "01"), scan(2, "1")]).total, 2);
  assert(!validCode(""));
  assert(!validCode("abc\n123"));
  assert.equal(csvField("=1+2"), '"\'=1+2"');
});
test("Kayıtlı ürün barkoduna ikinci ürün eklenir ve tek tek çıkış yapılır", () => {
  const code = "6935364085476";
  const legacy = scan(1, code);
  assert.equal(stockQuantity(legacy), 1);
  assert(isSharedBarcode(legacy));
  assert(!isRetailBarcode("6935364085475"));
  assert(!isSharedBarcode({ ...legacy, sharedBarcode: false }));
  const events = [legacy, scan(2, code, { version: 2, quantity: 2 })];
  const total = () => currentStock(events).list[0].count;
  assert.equal(total(), 2);
  assert.equal(currentStock(events).list[0].devices.length, 1);
  events.push(scan(3, code, { version: 3, kind: "out", quantity: 1 }));
  assert.equal(total(), 1);
  events.push(scan(4, code, { version: 4, kind: "out", quantity: 0 }));
  assert.equal(total(), 0);
  assert.deepEqual([...countBarcodes([code, "SN-01", code])], [[code, 2], ["SN-01", 1]]);
});
